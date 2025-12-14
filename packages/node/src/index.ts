// Providers
export type {
  Provider,
  ProviderConfig,
  ProviderRegistry,
  CreatePaymentInput,
  CreatePaymentOutput,
  WebhookContext,
  WebhookResult,
} from "./providers/index.js";

export {
  createProviderRegistry,
  createMockProvider,
  createMockWebhookPayload,
  createRazorpayProvider,
  createCashfreeProvider,
  type MockProviderConfig,
  type RazorpayProviderConfig,
  type CashfreeProviderConfig,
} from "./providers/index.js";

// Replay Cache
export type { ReplayCache } from "./replay-cache.js";
export { createInMemoryReplayCache, createNoOpReplayCache } from "./replay-cache.js";

// Logger
export type { Logger } from "./logger.js";
export { createConsoleLogger, noopLogger } from "./logger.js";

// Middleware
export type { I402Request, I402Response, I402MiddlewareConfig, ProofHeaderSource } from "./middleware.js";
export {
  X402_HEADERS,
  i402Middleware,
  requireI402Proof,
  rawBodyMiddleware,
  encodeProofHeader,
  encodeChallengeHeader,
} from "./middleware.js";

// Webhook Handler
export type {
  WebhookStorage,
  KeyPairProvider,
  WebhookHandlerConfig,
  WebhookHandlerResult,
} from "./webhook.js";
export { createWebhookHandler, createWebhookMiddleware } from "./webhook.js";

// Re-export useful types from core
export type {
  I402Requirement,
  I402PaymentProof,
  I402PaymentProofPayload,
  I402Receipt,
  I402Problem,
  I402KeyPair,
} from "@i402/core";
