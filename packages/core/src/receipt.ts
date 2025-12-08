import type {
  I402Receipt,
  I402ReceiptPayload,
  I402Requirement,
  I402PaymentProofPayload,
  I402KeyPair,
} from "./types.js";
import { signCompactJWS, verifyCompactJWS } from "./crypto/jws.js";
import { generateUUIDv7 } from "./utils/uuid.js";
import { nowISO, isExpired } from "./utils/time.js";
import { I402_DEFAULTS } from "./constants.js";

/**
 * Input for building a receipt payload
 */
export interface BuildReceiptPayloadInput {
  /** The requirement that was paid */
  requirement: I402Requirement;
  /** The payment proof (without signature) */
  proof: I402PaymentProofPayload;
  /** Issuer identifier (e.g., domain name) */
  issuer: string;
  /** Time-to-live in seconds (defaults to 300) */
  ttlSeconds?: number;
  /** Issue timestamp (defaults to now) */
  issuedAt?: string | Date;
}

/**
 * Build a receipt payload (without ID and signature)
 */
export function buildReceiptPayload(input: BuildReceiptPayloadInput): I402ReceiptPayload {
  const ttl = input.ttlSeconds ?? I402_DEFAULTS.RECEIPT_TTL_SECONDS;
  const issuedAt =
    input.issuedAt instanceof Date
      ? input.issuedAt.toISOString()
      : input.issuedAt ?? nowISO();

  const expiresAt = new Date(new Date(issuedAt).getTime() + ttl * 1000).toISOString();

  return {
    requirement: input.requirement,
    proof: input.proof,
    issuedAt,
    expiresAt,
    issuer: input.issuer,
  };
}

/**
 * Sign a receipt payload to create a complete receipt
 */
export async function signReceipt(
  payload: I402ReceiptPayload,
  keyPair: I402KeyPair
): Promise<I402Receipt> {
  const id = generateUUIDv7();

  const signPayload = {
    id,
    ...payload,
  };

  const signature = await signCompactJWS(signPayload as Record<string, unknown>, keyPair.privateKey, {
    kid: keyPair.kid,
    typ: "i402-receipt+jwt",
  });

  return {
    id,
    ...payload,
    signature,
    signatureAlg: "EdDSA",
  };
}

/**
 * Verify a receipt signature
 */
export async function verifyReceipt(
  receipt: I402Receipt,
  publicKey: Uint8Array
): Promise<boolean> {
  const result = await verifyCompactJWS(receipt.signature, publicKey);

  if (!result.valid || !result.payload) {
    return false;
  }

  // Verify the payload matches critical receipt fields
  return (
    result.payload.id === receipt.id &&
    result.payload.issuer === receipt.issuer &&
    result.payload.issuedAt === receipt.issuedAt &&
    result.payload.expiresAt === receipt.expiresAt
  );
}

/**
 * Check if a receipt is expired
 */
export function isReceiptExpired(receipt: I402Receipt, now?: Date): boolean {
  return isExpired(receipt.expiresAt, now);
}

/**
 * Check if a receipt is valid (signature verified and not expired)
 */
export async function isReceiptValid(
  receipt: I402Receipt,
  publicKey: Uint8Array,
  now?: Date
): Promise<boolean> {
  if (isReceiptExpired(receipt, now)) {
    return false;
  }

  return verifyReceipt(receipt, publicKey);
}

/**
 * Validate that a receipt matches a requirement
 */
export function receiptMatchesRequirement(
  receipt: I402Receipt,
  requirementId: string
): boolean {
  return (
    receipt.requirement.id === requirementId && receipt.proof.requirementId === requirementId
  );
}

/**
 * Get remaining TTL for a receipt in seconds
 */
export function getReceiptTTL(receipt: I402Receipt, now?: Date): number {
  const expiresAt = new Date(receipt.expiresAt).getTime();
  const current = (now ?? new Date()).getTime();
  const remaining = Math.floor((expiresAt - current) / 1000);
  return Math.max(0, remaining);
}
