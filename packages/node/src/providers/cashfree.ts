import { createHmac, timingSafeEqual } from "node:crypto";
import { nowISO, type I402PaymentProofPayload } from "@i402/core";
import type {
  Provider,
  ProviderConfig,
  CreatePaymentInput,
  CreatePaymentOutput,
  WebhookContext,
  WebhookResult,
} from "./interface.js";

/**
 * Cashfree provider configuration
 */
export interface CashfreeProviderConfig extends ProviderConfig {
  /** Cashfree App ID */
  apiKey: string;
  /** Cashfree Secret Key */
  apiSecret: string;
  /** Webhook secret for signature verification */
  webhookSecret: string;
  /** API base URL (defaults to Cashfree production) */
  baseUrl?: string;
  /** API version */
  apiVersion?: string;
}

/**
 * Cashfree order response
 */
interface CashfreeOrder {
  cf_order_id: string;
  order_id: string;
  order_status: string;
  order_amount: number;
  order_currency: string;
  payment_session_id: string;
  order_expiry_time: string;
}

/**
 * Cashfree webhook payment entity
 */
interface CashfreePaymentEntity {
  cf_payment_id: string;
  order_id: string;
  payment_status: string;
  payment_amount: number;
  payment_currency: string;
  payment_method: {
    upi?: { upi_id?: string };
    card?: { card_number?: string };
    netbanking?: { netbanking_bank_name?: string };
  };
  payment_time: string;
}

/**
 * Create a Cashfree payment provider
 *
 * Note: This is a reference implementation. Adjust API calls
 * based on the actual Cashfree API version you're using.
 */
export function createCashfreeProvider(config: CashfreeProviderConfig): Provider {
  const {
    apiKey,
    apiSecret,
    webhookSecret,
    baseUrl = "https://api.cashfree.com/pg",
    apiVersion = "2023-08-01",
  } = config;

  if (!apiKey || !apiSecret) {
    throw new Error("Cashfree provider requires apiKey and apiSecret");
  }

  if (!webhookSecret) {
    throw new Error("Cashfree provider requires webhookSecret for webhook verification");
  }

  return {
    name: "cashfree",

    async createPayment(input: CreatePaymentInput): Promise<CreatePaymentOutput> {
      const { requirement, idempotencyKey, customer } = input;

      const orderPayload = {
        order_id: requirement.id,
        order_amount: Number(requirement.maxAmountRequired) / 100, // Cashfree uses rupees
        order_currency: requirement.currency,
        order_note: requirement.description ?? requirement.resource,
        order_meta: {
          return_url: requirement.callback,
          notify_url: requirement.callback,
          payment_methods: requirement.scheme === "i402:upi" ? "upi" : undefined,
        },
        customer_details: {
          customer_id: requirement.payTo,
          customer_email: customer?.email ?? "customer@example.com",
          customer_phone: customer?.phone ?? "9999999999",
          customer_name: customer?.name ?? "Customer",
        },
        order_tags: {
          resource: requirement.resource,
          idempotencyKey,
        },
      };

      const response = await fetch(`${baseUrl}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": apiKey,
          "x-client-secret": apiSecret,
          "x-api-version": apiVersion,
          "x-idempotency-key": idempotencyKey,
        },
        body: JSON.stringify(orderPayload),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Cashfree API error: ${response.status} - ${error}`);
      }

      const order = (await response.json()) as CashfreeOrder;

      return {
        orderId: order.cf_order_id,
        redirectUrl: `https://payments.cashfree.com/order/#${order.payment_session_id}`,
        expiresAt: order.order_expiry_time,
        raw: order,
      };
    },

    verifyWebhookSignature(ctx: WebhookContext): boolean {
      // Cashfree sends signature in x-cf-signature header
      const signature = ctx.headers["x-cf-signature"] ?? ctx.headers["x-webhook-signature"];
      if (typeof signature !== "string") {
        return false;
      }

      try {
        // Cashfree uses timestamp.rawBody format for signature
        const timestamp = ctx.headers["x-cf-timestamp"] ?? ctx.headers["x-webhook-timestamp"];
        const signatureData = timestamp ? `${timestamp}${ctx.rawBody}` : ctx.rawBody;

        const expectedSignature = createHmac("sha256", webhookSecret)
          .update(signatureData)
          .digest("base64");

        return timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
      } catch {
        return false;
      }
    },

    async parseWebhook(ctx: WebhookContext): Promise<WebhookResult | null> {
      if (!this.verifyWebhookSignature(ctx)) {
        return null;
      }

      try {
        const payload = JSON.parse(ctx.rawBody);
        const eventType = payload.type as string;
        const payment = payload.data?.payment as CashfreePaymentEntity | undefined;

        if (!payment) {
          return null;
        }

        // Map Cashfree status to our status
        let status: I402PaymentProofPayload["status"];
        if (payment.payment_status === "SUCCESS") {
          status = "captured";
        } else if (payment.payment_status === "PENDING") {
          status = "authorized";
        } else {
          status = "failed";
        }

        // Determine payment method
        let method: "upi" | "card" | "netbanking" | undefined;
        let vpa: string | undefined;
        let last4: string | undefined;

        if (payment.payment_method?.upi) {
          method = "upi";
          vpa = payment.payment_method.upi.upi_id;
        } else if (payment.payment_method?.card) {
          method = "card";
          last4 = payment.payment_method.card.card_number?.slice(-4);
        } else if (payment.payment_method?.netbanking) {
          method = "netbanking";
        }

        return {
          proof: {
            requirementId: payment.order_id,
            provider: "cashfree",
            providerPaymentId: String(payment.cf_payment_id),
            status,
            amountPaid: String(Math.round(payment.payment_amount * 100)), // Convert to paise
            currency: "INR",
            paidAt: payment.payment_time ?? nowISO(),
            idempotencyKey: `cf_${payment.cf_payment_id}`,
            metadata: {
              method,
              vpa,
              last4,
            },
          },
          correlationId: payment.order_id,
          eventType,
        };
      } catch {
        return null;
      }
    },
  };
}
