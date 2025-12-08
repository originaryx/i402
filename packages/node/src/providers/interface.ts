import type { I402Requirement, I402PaymentProofPayload } from "@i402/core";

/**
 * Provider configuration options
 */
export interface ProviderConfig {
  /** API key for provider authentication */
  apiKey?: string;
  /** API secret for provider authentication */
  apiSecret?: string;
  /** Secret for verifying webhook signatures */
  webhookSecret?: string;
  /** Base URL for API (useful for testing) */
  baseUrl?: string;
}

/**
 * Input for creating a payment
 */
export interface CreatePaymentInput {
  /** The payment requirement */
  requirement: I402Requirement;
  /** Idempotency key for this payment attempt */
  idempotencyKey: string;
  /** Optional customer information */
  customer?: {
    email?: string;
    phone?: string;
    name?: string;
  };
}

/**
 * Output from creating a payment
 */
export interface CreatePaymentOutput {
  /** Provider's order/session ID */
  orderId: string;
  /** URL to redirect user for payment */
  redirectUrl?: string;
  /** UPI intent URI for mobile deep linking */
  intentUri?: string;
  /** When the payment session expires */
  expiresAt?: string;
  /** Provider-specific response data */
  raw?: unknown;
}

/**
 * Context for processing webhooks
 */
export interface WebhookContext {
  /** Raw request body as string */
  rawBody: string;
  /** Request headers (lowercase keys) */
  headers: Record<string, string | string[] | undefined>;
  /** Request path */
  path: string;
}

/**
 * Result of processing a webhook
 */
export interface WebhookResult {
  /** The payment proof payload (without signature) */
  proof: I402PaymentProofPayload;
  /** Correlation ID to look up the original requirement */
  correlationId: string;
  /** The event type from the provider */
  eventType: string;
}

/**
 * Payment provider interface
 *
 * Implement this interface to add support for a new payment provider.
 */
export interface Provider {
  /** Provider name (e.g., 'razorpay', 'cashfree') */
  readonly name: string;

  /**
   * Create a payment session/order with the provider
   */
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentOutput>;

  /**
   * Verify the signature of a webhook request
   */
  verifyWebhookSignature(ctx: WebhookContext): boolean;

  /**
   * Parse a webhook and extract payment proof
   * Returns null if the event is not a payment event we care about
   */
  parseWebhook(ctx: WebhookContext): Promise<WebhookResult | null>;
}

/**
 * Registry for managing multiple providers
 */
export interface ProviderRegistry {
  /**
   * Register a provider
   */
  register(provider: Provider): void;

  /**
   * Get a provider by name
   */
  get(name: string): Provider | undefined;

  /**
   * List all registered provider names
   */
  list(): string[];

  /**
   * Check if a provider is registered
   */
  has(name: string): boolean;
}

/**
 * Create a new provider registry
 */
export function createProviderRegistry(): ProviderRegistry {
  const providers = new Map<string, Provider>();

  return {
    register(provider: Provider): void {
      providers.set(provider.name, provider);
    },

    get(name: string): Provider | undefined {
      return providers.get(name);
    },

    list(): string[] {
      return [...providers.keys()];
    },

    has(name: string): boolean {
      return providers.has(name);
    },
  };
}
