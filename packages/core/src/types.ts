import type {
  I402_SCHEMES,
  I402_NETWORKS,
  I402_ERROR_TYPES,
} from "./constants.js";

/**
 * Supported i402 payment schemes
 */
export type I402Scheme = (typeof I402_SCHEMES)[keyof typeof I402_SCHEMES];

/**
 * Supported i402 payment networks
 */
export type I402Network = (typeof I402_NETWORKS)[keyof typeof I402_NETWORKS];

/**
 * i402 error type URIs
 */
export type I402ErrorType = (typeof I402_ERROR_TYPES)[keyof typeof I402_ERROR_TYPES];

/**
 * Supported currency codes (INR only in v0.1)
 */
export type CurrencyCode = "INR";

/**
 * Payment status values
 */
export type PaymentStatus = "authorized" | "captured" | "failed";

/**
 * Payment method types
 */
export type PaymentMethod = "upi" | "card" | "netbanking" | "wallet";

/**
 * A payment requirement that can appear in the x402 accepts array.
 * Represents one payment option the client can choose to fulfill.
 */
export interface I402Requirement {
  /** Payment scheme identifier */
  readonly scheme: I402Scheme;
  /** Payment network identifier */
  readonly network: I402Network;
  /** Unique requirement identifier (UUIDv7) */
  readonly id: string;
  /** Protocol version */
  readonly version: "i402/0.1";
  /** Currency code */
  readonly currency: CurrencyCode;
  /** Maximum amount required in smallest unit (paise) as string */
  readonly maxAmountRequired: string;
  /** Resource path or identifier being paid for */
  readonly resource: string;
  /** Human-readable description of the purchase */
  readonly description?: string;
  /** Merchant identifier (not raw VPA) */
  readonly payTo: string;
  /** Suggested payment provider name */
  readonly provider?: string;
  /** HTTPS URL for payment webhooks */
  readonly callback: string;
  /** Maximum time to complete payment in seconds */
  readonly maxTimeoutSeconds?: number;
  /** Extension fields */
  readonly metadata?: Readonly<I402RequirementMetadata>;
}

/**
 * Optional metadata for requirements
 */
export interface I402RequirementMetadata {
  /** Purpose code */
  purpose?: string;
  /** Jurisdiction code (must be 'in' for v0.1) */
  jurisdiction?: "in";
  /** Hash of audit-relevant data */
  auditHash?: string;
  /** Additional extension fields */
  [key: string]: unknown;
}

/**
 * A signed attestation that a payment has been made.
 */
export interface I402PaymentProof {
  /** The id of the requirement this proof satisfies */
  readonly requirementId: string;
  /** Provider that processed the payment */
  readonly provider: string;
  /** Provider's unique payment identifier */
  readonly providerPaymentId: string;
  /** Payment status */
  readonly status: PaymentStatus;
  /** Amount paid in smallest currency unit (paise) */
  readonly amountPaid: string;
  /** Currency code */
  readonly currency: CurrencyCode;
  /** ISO 8601 UTC timestamp of payment */
  readonly paidAt: string;
  /** Idempotency key for this payment */
  readonly idempotencyKey: string;
  /** ID of bridged payment (for future cross-border support) */
  readonly bridgedPaymentId?: string;
  /** Compact JWS signature */
  readonly signature: string;
  /** Signature algorithm */
  readonly signatureAlg: "EdDSA";
  /** Additional payment details */
  readonly metadata?: Readonly<I402PaymentProofMetadata>;
}

/**
 * Proof metadata with payment method details
 */
export interface I402PaymentProofMetadata {
  /** Payment method used */
  method?: PaymentMethod;
  /** UPI VPA (partial or masked) */
  vpa?: string;
  /** Last 4 digits of card */
  last4?: string;
  /** Additional fields */
  [key: string]: unknown;
}

/**
 * Proof payload without signature fields, used for signing
 */
export type I402PaymentProofPayload = Omit<I402PaymentProof, "signature" | "signatureAlg">;

/**
 * A signed record binding a requirement to its proof.
 */
export interface I402Receipt {
  /** Unique receipt identifier (UUIDv7) */
  readonly id: string;
  /** The original requirement */
  readonly requirement: I402Requirement;
  /** The payment proof (without signature) */
  readonly proof: I402PaymentProofPayload;
  /** ISO 8601 UTC timestamp when issued */
  readonly issuedAt: string;
  /** ISO 8601 UTC timestamp when expires */
  readonly expiresAt: string;
  /** Issuer identifier (domain or key ID) */
  readonly issuer: string;
  /** Compact JWS signature */
  readonly signature: string;
  /** Signature algorithm */
  readonly signatureAlg: "EdDSA";
}

/**
 * Receipt payload without signature fields, used for signing
 */
export type I402ReceiptPayload = Omit<I402Receipt, "id" | "signature" | "signatureAlg">;

/**
 * RFC 7807 Problem Details object for i402 errors
 */
export interface I402Problem {
  /** Error type URI */
  readonly type: I402ErrorType | `https://i402.org/errors/${string}`;
  /** Human-readable error title */
  readonly title: string;
  /** HTTP status code */
  readonly status: 400 | 402 | 403 | 404 | 409 | 410 | 500 | 502;
  /** Human-readable error description */
  readonly detail: string;
  /** URI identifying this specific error occurrence */
  readonly instance?: string;
  /** Required payment amount */
  readonly "required-amount"?: string;
  /** List of accepted provider names */
  readonly "accepted-providers"?: readonly string[];
  /** URIs of relevant policies */
  readonly "policy-sources"?: readonly string[];
  /** Additional fields */
  readonly [key: string]: unknown;
}

/**
 * Discovery document served at .well-known/i402.json
 */
export interface I402Discovery {
  /** Protocol version */
  readonly version: "i402/0.1";
  /** Supported payment schemes */
  readonly schemes: readonly I402Scheme[];
  /** Supported provider names */
  readonly providers: readonly string[];
  /** Base URL for webhook callbacks */
  readonly callbackBase?: string;
  /** Legacy callback field (alias for callbackBase) */
  readonly callback?: string;
  /** URI to JWKS for signature verification */
  readonly jwksUri?: string;
  /** Public key (base64url-encoded) */
  readonly publicKey?: string;
}

/**
 * HTTP 402 response body structure compatible with x402
 */
export interface I402Http402Body {
  /** x402 protocol version */
  readonly x402Version: 1;
  /** Array of payment options */
  readonly accepts: readonly I402Requirement[];
  /** Error message */
  readonly error: string;
}

/**
 * Ed25519 key pair for signing
 */
export interface I402KeyPair {
  /** Ed25519 private key (32 or 64 bytes) */
  readonly privateKey: Uint8Array;
  /** Ed25519 public key (32 bytes) */
  readonly publicKey: Uint8Array;
  /** Key identifier */
  readonly kid: string;
}

/**
 * JWK representation of an Ed25519 public key
 */
export interface I402JWK {
  /** Key type (always 'OKP' for Ed25519) */
  readonly kty: "OKP";
  /** Curve (always 'Ed25519') */
  readonly crv: "Ed25519";
  /** Key identifier */
  readonly kid: string;
  /** Base64url-encoded public key */
  readonly x: string;
  /** Key use (always 'sig' for signing) */
  readonly use: "sig";
}

/**
 * JWKS (JSON Web Key Set) document
 */
export interface I402JWKS {
  readonly keys: readonly I402JWK[];
}
