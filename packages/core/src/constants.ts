/**
 * Current version of the i402 protocol
 */
export const I402_VERSION = "i402/0.1" as const;

/**
 * Supported payment schemes
 */
export const I402_SCHEMES = {
  UPI: "i402:upi",
  INR: "i402:inr",
  ERCDC: "i402:ercdc",
} as const;

/**
 * Payment network identifiers
 */
export const I402_NETWORKS = {
  UPI: "in.upi",
  INR: "in.inr",
  ERCDC: "in.ercdc",
} as const;

/**
 * Canonical error type URIs
 */
export const I402_ERROR_TYPES = {
  PAYMENT_REQUIRED: "https://i402.org/errors/payment-required",
  INVALID_PROOF: "https://i402.org/errors/invalid-proof",
  EXPIRED_PROOF: "https://i402.org/errors/expired-proof",
  EXPIRED_REQUIREMENT: "https://i402.org/errors/expired-requirement",
  INVALID_REQUIREMENT: "https://i402.org/errors/invalid-requirement",
  REPLAY_DETECTED: "https://i402.org/errors/replay-detected",
  PROVIDER_ERROR: "https://i402.org/errors/provider-error",
} as const;

/**
 * Default configuration values
 */
export const I402_DEFAULTS = {
  /** Default timeout in seconds for payment completion */
  MAX_TIMEOUT_SECONDS: 300,
  /** Maximum allowed timeout in seconds */
  MAX_ALLOWED_TIMEOUT: 600,
  /** Default receipt time-to-live in seconds */
  RECEIPT_TTL_SECONDS: 300,
  /** Default idempotency bucket size in milliseconds (1 hour) */
  IDEMPOTENCY_BUCKET_MS: 3600000,
} as const;

/**
 * Scheme to network mapping
 */
export const SCHEME_NETWORK_MAP: Record<
  (typeof I402_SCHEMES)[keyof typeof I402_SCHEMES],
  (typeof I402_NETWORKS)[keyof typeof I402_NETWORKS]
> = {
  [I402_SCHEMES.UPI]: I402_NETWORKS.UPI,
  [I402_SCHEMES.INR]: I402_NETWORKS.INR,
  [I402_SCHEMES.ERCDC]: I402_NETWORKS.ERCDC,
} as const;
