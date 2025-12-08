import type {
  I402Requirement,
  I402PaymentProof,
  I402PaymentProofPayload,
  I402Receipt,
  I402Scheme,
  I402Network,
} from "./types.js";
import { I402_SCHEMES, I402_NETWORKS, I402_DEFAULTS } from "./constants.js";

/**
 * Error thrown when validation fails
 */
export class I402ValidationError extends Error {
  readonly invalidValue: unknown;
  readonly field?: string;

  constructor(message: string, invalidValue?: unknown, field?: string) {
    super(message);
    this.name = "I402ValidationError";
    this.invalidValue = invalidValue;
    this.field = field;
  }
}

const SCHEME_VALUES = Object.values(I402_SCHEMES) as string[];
const NETWORK_VALUES = Object.values(I402_NETWORKS) as string[];

/**
 * Check if a value is a valid i402 scheme
 */
export function isValidI402Scheme(value: unknown): value is I402Scheme {
  return typeof value === "string" && SCHEME_VALUES.includes(value);
}

/**
 * Check if a value is a valid i402 network
 */
export function isValidI402Network(value: unknown): value is I402Network {
  return typeof value === "string" && NETWORK_VALUES.includes(value);
}

/**
 * Check if a string is a valid UUIDv7
 */
export function isValidUUIDv7(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Check if a string is a valid UUID (any version)
 */
export function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Check if a string is a valid HTTPS URL
 */
export function isValidHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Check if a string contains only digits (for amount validation)
 */
export function isValidAmountString(value: string): boolean {
  return /^\d+$/.test(value) && value.length > 0;
}

/**
 * Check if a string is a valid ISO 8601 UTC timestamp
 */
export function isValidISOTimestamp(value: string): boolean {
  const date = new Date(value);
  return !isNaN(date.getTime()) && value.endsWith("Z");
}

/**
 * Validate an I402Requirement object
 */
export function isValidI402Requirement(value: unknown): value is I402Requirement {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const v = value as Record<string, unknown>;

  // Required fields
  if (!isValidI402Scheme(v.scheme)) return false;
  if (!isValidI402Network(v.network)) return false;
  if (typeof v.id !== "string" || !isValidUUIDv7(v.id)) return false;
  if (v.version !== "i402/0.1") return false;
  if (v.currency !== "INR") return false;
  if (typeof v.maxAmountRequired !== "string" || !isValidAmountString(v.maxAmountRequired)) {
    return false;
  }
  if (typeof v.resource !== "string" || v.resource.length === 0) return false;
  if (typeof v.payTo !== "string" || v.payTo.length === 0) return false;
  if (typeof v.callback !== "string" || !isValidHttpsUrl(v.callback)) return false;

  // Optional fields
  if (v.description !== undefined && typeof v.description !== "string") return false;
  if (v.provider !== undefined && typeof v.provider !== "string") return false;
  if (v.maxTimeoutSeconds !== undefined) {
    if (
      typeof v.maxTimeoutSeconds !== "number" ||
      v.maxTimeoutSeconds <= 0 ||
      v.maxTimeoutSeconds > I402_DEFAULTS.MAX_ALLOWED_TIMEOUT
    ) {
      return false;
    }
  }
  if (v.metadata !== undefined && (typeof v.metadata !== "object" || v.metadata === null)) {
    return false;
  }

  return true;
}

/**
 * Validate an I402Requirement and throw if invalid
 */
export function validateI402Requirement(value: unknown): I402Requirement {
  if (!isValidI402Requirement(value)) {
    throw new I402ValidationError("Invalid I402Requirement", value);
  }
  return value;
}

/**
 * Validate an I402PaymentProof object
 */
export function isValidI402PaymentProof(value: unknown): value is I402PaymentProof {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const v = value as Record<string, unknown>;

  // Required fields
  if (typeof v.requirementId !== "string" || v.requirementId.length === 0) return false;
  if (typeof v.provider !== "string" || v.provider.length === 0) return false;
  if (typeof v.providerPaymentId !== "string" || v.providerPaymentId.length === 0) return false;
  if (v.status !== "authorized" && v.status !== "captured" && v.status !== "failed") return false;
  if (typeof v.amountPaid !== "string" || !isValidAmountString(v.amountPaid)) return false;
  if (v.currency !== "INR") return false;
  if (typeof v.paidAt !== "string" || !isValidISOTimestamp(v.paidAt)) return false;
  if (typeof v.idempotencyKey !== "string" || v.idempotencyKey.length === 0) return false;
  if (typeof v.signature !== "string" || v.signature.length === 0) return false;
  if (v.signatureAlg !== "EdDSA") return false;

  // Optional fields
  if (v.bridgedPaymentId !== undefined && typeof v.bridgedPaymentId !== "string") return false;
  if (v.metadata !== undefined && (typeof v.metadata !== "object" || v.metadata === null)) {
    return false;
  }

  return true;
}

/**
 * Validate an I402PaymentProof and throw if invalid
 */
export function validateI402PaymentProof(value: unknown): I402PaymentProof {
  if (!isValidI402PaymentProof(value)) {
    throw new I402ValidationError("Invalid I402PaymentProof", value);
  }
  return value;
}

/**
 * Validate a proof payload (without signature)
 */
export function isValidI402PaymentProofPayload(value: unknown): value is I402PaymentProofPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const v = value as Record<string, unknown>;

  if (typeof v.requirementId !== "string" || v.requirementId.length === 0) return false;
  if (typeof v.provider !== "string" || v.provider.length === 0) return false;
  if (typeof v.providerPaymentId !== "string" || v.providerPaymentId.length === 0) return false;
  if (v.status !== "authorized" && v.status !== "captured" && v.status !== "failed") return false;
  if (typeof v.amountPaid !== "string" || !isValidAmountString(v.amountPaid)) return false;
  if (v.currency !== "INR") return false;
  if (typeof v.paidAt !== "string" || !isValidISOTimestamp(v.paidAt)) return false;
  if (typeof v.idempotencyKey !== "string" || v.idempotencyKey.length === 0) return false;

  return true;
}

/**
 * Validate an I402Receipt object
 */
export function isValidI402Receipt(value: unknown): value is I402Receipt {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const v = value as Record<string, unknown>;

  // Required fields
  if (typeof v.id !== "string" || !isValidUUIDv7(v.id)) return false;
  if (!isValidI402Requirement(v.requirement)) return false;
  if (!isValidI402PaymentProofPayload(v.proof)) return false;
  if (typeof v.issuedAt !== "string" || !isValidISOTimestamp(v.issuedAt)) return false;
  if (typeof v.expiresAt !== "string" || !isValidISOTimestamp(v.expiresAt)) return false;
  if (typeof v.issuer !== "string" || v.issuer.length === 0) return false;
  if (typeof v.signature !== "string" || v.signature.length === 0) return false;
  if (v.signatureAlg !== "EdDSA") return false;

  // Logical validation: expiresAt must be after issuedAt
  const issuedAt = new Date(v.issuedAt).getTime();
  const expiresAt = new Date(v.expiresAt).getTime();
  if (expiresAt <= issuedAt) return false;

  return true;
}

/**
 * Validate an I402Receipt and throw if invalid
 */
export function validateI402Receipt(value: unknown): I402Receipt {
  if (!isValidI402Receipt(value)) {
    throw new I402ValidationError("Invalid I402Receipt", value);
  }
  return value;
}
