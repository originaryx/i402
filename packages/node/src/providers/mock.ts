import { generateUUIDv7, nowISO } from "@i402/core";
import type {
  Provider,
  ProviderConfig,
  CreatePaymentInput,
  CreatePaymentOutput,
  WebhookContext,
  WebhookResult,
} from "./interface.js";

/**
 * Mock provider configuration
 */
export interface MockProviderConfig extends ProviderConfig {
  /** Simulate payment status (default: captured) */
  simulatedStatus?: "authorized" | "captured" | "failed";
  /** Simulate delay in ms before responding */
  simulatedDelayMs?: number;
  /** Whether webhooks should pass signature verification */
  webhookValid?: boolean;
}

/**
 * Create a mock provider for testing
 *
 * The mock provider simulates payment flows without making real API calls.
 * Useful for development and testing.
 */
export function createMockProvider(config: MockProviderConfig = {}): Provider {
  const {
    simulatedStatus = "captured",
    simulatedDelayMs = 0,
    webhookValid = true,
    // webhookSecret is available in config but not needed for mock validation
  } = config;

  return {
    name: "mock",

    async createPayment(input: CreatePaymentInput): Promise<CreatePaymentOutput> {
      if (simulatedDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, simulatedDelayMs));
      }

      const orderId = `mock_order_${generateUUIDv7().slice(0, 8)}`;
      const paymentId = `mock_pay_${generateUUIDv7().slice(0, 8)}`;

      return {
        orderId,
        redirectUrl: `https://mock.i402.dev/pay/${orderId}`,
        intentUri: `upi://pay?pa=mock@upi&pn=Mock&am=${Number(input.requirement.maxAmountRequired) / 100}&tn=${orderId}`,
        expiresAt: new Date(
          Date.now() + (input.requirement.maxTimeoutSeconds ?? 300) * 1000
        ).toISOString(),
        raw: {
          orderId,
          paymentId,
          simulatedStatus,
          requirement: input.requirement,
        },
      };
    },

    verifyWebhookSignature(_ctx: WebhookContext): boolean {
      // Mock provider accepts all webhooks or rejects all based on config
      return webhookValid;
    },

    async parseWebhook(ctx: WebhookContext): Promise<WebhookResult | null> {
      if (!this.verifyWebhookSignature(ctx)) {
        return null;
      }

      try {
        const payload = JSON.parse(ctx.rawBody);

        // Support both direct proof format and wrapped event format
        const eventType = payload.event ?? "payment.captured";
        const payment = payload.payment ?? payload;

        if (!payment.requirementId || !payment.providerPaymentId) {
          return null;
        }

        return {
          proof: {
            requirementId: payment.requirementId,
            provider: "mock",
            providerPaymentId: payment.providerPaymentId ?? `mock_${generateUUIDv7().slice(0, 8)}`,
            status: payment.status ?? simulatedStatus,
            amountPaid: payment.amountPaid ?? payment.amount ?? "0",
            currency: "INR",
            paidAt: payment.paidAt ?? nowISO(),
            idempotencyKey: payment.idempotencyKey ?? `mock_${Date.now()}`,
            metadata: {
              method: payment.method ?? "upi",
              vpa: payment.vpa,
            },
          },
          correlationId: payment.orderId ?? payment.requirementId,
          eventType,
        };
      } catch {
        return null;
      }
    },
  };
}

/**
 * Create a mock webhook payload for testing
 */
export function createMockWebhookPayload(
  requirementId: string,
  options: {
    status?: "authorized" | "captured" | "failed";
    amount?: string;
    orderId?: string;
    paymentId?: string;
    idempotencyKey?: string;
  } = {}
): {
  body: string;
  headers: Record<string, string>;
} {
  const {
    status = "captured",
    amount = "50000",
    orderId = `mock_order_${Date.now()}`,
    paymentId = `mock_pay_${Date.now()}`,
    idempotencyKey = `mock_${Date.now()}`,
  } = options;

  const payload = {
    event: `payment.${status}`,
    payment: {
      requirementId,
      orderId,
      providerPaymentId: paymentId,
      status,
      amountPaid: amount,
      paidAt: nowISO(),
      idempotencyKey,
      method: "upi",
      vpa: "user@upi",
    },
  };

  return {
    body: JSON.stringify(payload),
    headers: {
      "content-type": "application/json",
      "x-mock-signature": "valid",
    },
  };
}
