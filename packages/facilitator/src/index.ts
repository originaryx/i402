// Types
export type {
  VerificationStatus,
  SettlementStatus,
  VerifyResult,
  SettleResult,
  VerifyInput,
  SettleInput,
  FacilitatorStorage,
  FacilitatorKeyPairProvider,
  FacilitatorConfig,
  Facilitator,
} from "./types.js";

// Facilitator
export {
  createFacilitator,
  createInMemoryFacilitatorStorage,
  createSimpleKeyPairProvider,
} from "./facilitator.js";

// Re-export useful types from dependencies
export type {
  I402Requirement,
  I402PaymentProof,
  I402PaymentProofPayload,
  I402Receipt,
} from "@i402/core";

export type { ProviderRegistry, ReplayCache, Logger } from "@i402/node";
