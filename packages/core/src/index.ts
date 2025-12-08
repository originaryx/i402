// Constants
export {
  I402_VERSION,
  I402_SCHEMES,
  I402_NETWORKS,
  I402_ERROR_TYPES,
  I402_DEFAULTS,
  SCHEME_NETWORK_MAP,
} from "./constants.js";

// Types
export type {
  I402Scheme,
  I402Network,
  I402ErrorType,
  CurrencyCode,
  PaymentStatus,
  PaymentMethod,
  I402Requirement,
  I402RequirementMetadata,
  I402PaymentProof,
  I402PaymentProofPayload,
  I402PaymentProofMetadata,
  I402Receipt,
  I402ReceiptPayload,
  I402Problem,
  I402Discovery,
  I402Http402Body,
  I402KeyPair,
  I402JWK,
  I402JWKS,
} from "./types.js";

// Validation
export {
  I402ValidationError,
  isValidI402Scheme,
  isValidI402Network,
  isValidUUIDv7,
  isValidUUID,
  isValidHttpsUrl,
  isValidAmountString,
  isValidISOTimestamp,
  isValidI402Requirement,
  validateI402Requirement,
  isValidI402PaymentProof,
  validateI402PaymentProof,
  isValidI402PaymentProofPayload,
  isValidI402Receipt,
  validateI402Receipt,
} from "./validation.js";

// Requirement
export {
  buildI402Requirement,
  toHttp402Body,
  parseI402FromAccepts,
  hasI402Options,
  getNetworkForScheme,
  isValidSchemeNetworkPair,
  type BuildRequirementInput,
} from "./requirement.js";

// Proof
export {
  buildProofPayload,
  signProof,
  verifyProof,
  extractProofPayload,
  isSuccessfulProof,
  isFailedProof,
  type BuildProofPayloadInput,
} from "./proof.js";

// Receipt
export {
  buildReceiptPayload,
  signReceipt,
  verifyReceipt,
  isReceiptExpired,
  isReceiptValid,
  receiptMatchesRequirement,
  getReceiptTTL,
  type BuildReceiptPayloadInput,
} from "./receipt.js";

// Idempotency
export {
  generateIdempotencyKey,
  simpleIdempotencyKey,
  type IdempotencyInput,
} from "./idempotency.js";

// Errors
export {
  I402Error,
  paymentRequiredProblem,
  invalidProofProblem,
  expiredProofProblem,
  expiredRequirementProblem,
  invalidRequirementProblem,
  replayDetectedProblem,
  providerErrorProblem,
  createProblem,
  isI402Problem,
} from "./errors.js";

// Crypto
export {
  base64urlEncode,
  base64urlDecode,
  sha256,
  sha256Hex,
  generateKeyPair,
  exportJWK,
  exportJWKS,
  importPublicKeyFromJWK,
  importKeyPair,
  signCompactJWS,
  verifyCompactJWS,
  parseJWSPayloadUnsafe,
  parseJWSHeaderUnsafe,
  type JWSHeader,
  type JWSVerifyResult,
} from "./crypto/index.js";

// Utils
export {
  generateUUIDv7,
  isValidUUIDv7 as isUUIDv7,
  extractTimestampFromUUIDv7,
  nowISO,
  futureISO,
  isExpired,
  getTimeBucket,
} from "./utils/index.js";
