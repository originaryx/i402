// Resolver
export type { ResolverConfig, X402ChallengePayload } from "./resolver.js";
export {
  X402_HEADERS,
  parseI402FromResponse,
  parseI402FromBody,
  parseI402Challenge,
  parseX402ChallengeHeader,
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
  ProofHeadersV2,
} from "./agent.js";
export {
  consolePaymentHandler,
  encodeProofHeader,
  encodeProofHeaderLegacy,
  encodeProofHeadersV2,
  setProofHeaders,
  agentFetch,
  createAgentFetch,
  summarizePaymentRequirements,
} from "./agent.js";

// Re-export core types
export type { I402Requirement, I402PaymentProof, I402Receipt, I402Http402Body } from "@i402/core";
