import { createHmac, timingSafeEqual } from "node:crypto";
import { type I402PaymentProofPayload } from "@i402/core";
import type {
  Provider,
  ProviderConfig,
  CreatePaymentInput,
  CreatePaymentOutput,
  WebhookContext,
  WebhookResult,
} from "./interface.js";

/**
 * Razorpay provider configuration
 */
export interface RazorpayProviderConfig extends ProviderConfig {
  /** Razorpay key ID */
  apiKey: string;
  /** Razorpay key secret */
  apiSecret: string;
  /** Webhook secret for signature verification */
  webhookSecret: string;
  /** API base URL (defaults to Razorpay production) */
  baseUrl?: string;
}

/**
 * Razorpay order response
 */
interface RazorpayOrder {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  notes: Record<string, string>;
  created_at: number;
  short_url?: string;
}

/**
 * Razorpay webhook payment entity
 */
interface RazorpayPaymentEntity {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  status: string;
  order_id: string;
  method: string;
  vpa?: string;
  card?: {
    last4?: string;
  };
  notes: Record<string, string>;
  created_at: number;
}

/**
 * Create a Razorpay payment provider
 */
export function createRazorpayProvider(config: RazorpayProviderConfig): Provider {
  const { apiKey, apiSecret, webhookSecret, baseUrl = "https://api.razorpay.com/v1" } = config;

  if (!apiKey || !apiSecret) {
    throw new Error("Razorpay provider requires apiKey and apiSecret");
  }

  if (!webhookSecret) {
    throw new Error("Razorpay provider requires webhookSecret for webhook verification");
  }

  const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

  return {
    name: "razorpay",

    async createPayment(input: CreatePaymentInput): Promise<CreatePaymentOutput> {
      const { requirement, idempotencyKey, customer } = input;

      const orderPayload = {
        amount: Number(requirement.maxAmountRequired),
        currency: requirement.currency,
        receipt: requirement.id,
        notes: {
          resource: requirement.resource,
          payTo: requirement.payTo,
          idempotencyKey,
          ...(requirement.metadata?.purpose && { purpose: String(requirement.metadata.purpose) }),
        },
        ...(customer?.email && { customer_email: customer.email }),
        ...(customer?.phone && { customer_phone: customer.phone }),
      };

      const response = await fetch(`${baseUrl}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          "X-Razorpay-Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(orderPayload),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Razorpay API error: ${response.status} - ${error}`);
      }

      const order = (await response.json()) as RazorpayOrder;

      // Calculate expiry
      const timeoutSeconds = requirement.maxTimeoutSeconds ?? 300;
      const expiresAt = new Date(Date.now() + timeoutSeconds * 1000).toISOString();

      return {
        orderId: order.id,
        redirectUrl: order.short_url,
        expiresAt,
        raw: order,
      };
    },

    verifyWebhookSignature(ctx: WebhookContext): boolean {
      const signature = ctx.headers["x-razorpay-signature"];
      if (typeof signature !== "string") {
        return false;
      }

      try {
        const expectedSignature = createHmac("sha256", webhookSecret)
          .update(ctx.rawBody)
          .digest("hex");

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
        const event = payload.event as string;
        const payment = payload.payload?.payment?.entity as RazorpayPaymentEntity | undefined;

        if (!payment) {
          return null;
        }

        // Map Razorpay event to our status
        let status: I402PaymentProofPayload["status"];
        if (event === "payment.captured") {
          status = "captured";
        } else if (event === "payment.authorized") {
          status = "authorized";
        } else if (event === "payment.failed") {
          status = "failed";
        } else {
          // Ignore other events
          return null;
        }

        // Map payment method
        let method: "upi" | "card" | "netbanking" | undefined;
        if (payment.method === "upi") {
          method = "upi";
        } else if (payment.method === "card") {
          method = "card";
        } else if (payment.method === "netbanking") {
          method = "netbanking";
        }

        return {
          proof: {
            requirementId: payment.notes?.receipt ?? payment.order_id,
            provider: "razorpay",
            providerPaymentId: payment.id,
            status,
            amountPaid: String(payment.amount),
            currency: "INR",
            paidAt: new Date(payment.created_at * 1000).toISOString(),
            idempotencyKey: payment.notes?.idempotencyKey ?? `rp_${payment.id}`,
            metadata: {
              method,
              vpa: payment.vpa,
              last4: payment.card?.last4,
            },
          },
          correlationId: payment.order_id,
          eventType: event,
        };
      } catch {
        return null;
      }
    },
  };
}
