// Resolver
export type { ResolverConfig } from "./resolver.js";
export {
  parseI402FromResponse,
  parseI402FromBody,
  selectRequirement,
  isPaymentRequired,
  hasI402Options,
  getAvailableProviders,
  getAvailableSchemes,
  formatAmount,
} from "./resolver.js";

// Intent
export type { UPIIntentParams, PaymentAction } from "./intent.js";
export {
  buildUPIIntent,
  buildUPIIntentFromRequirement,
  determinePaymentAction,
  isValidUPIIntent,
  parseUPIIntent,
} from "./intent.js";

// Agent
export type {
  PaymentHandler,
  AgentRequestOptions,
  AgentRequestResult,
  PaymentSummary,
} from "./agent.js";
export {
  consolePaymentHandler,
  encodeProofHeader,
  agentFetch,
  createAgentFetch,
  summarizePaymentRequirements,
} from "./agent.js";

// Re-export core types
export type {
  I402Requirement,
  I402PaymentProof,
  I402Receipt,
  I402Http402Body,
} from "@i402/core";
