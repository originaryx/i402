import { sha256, base64urlEncode } from "./crypto/hash.js";
import { getTimeBucket } from "./utils/time.js";
import { I402_DEFAULTS } from "./constants.js";

/**
 * Input for generating an idempotency key
 */
export interface IdempotencyInput {
  /** Requirement ID */
  requirementId: string;
  /** Merchant identifier */
  payTo: string;
  /** Amount in paise */
  amount: string;
  /** Optional timestamp (defaults to now) */
  timestamp?: number;
  /** Optional bucket size in ms (defaults to 1 hour) */
  bucketSizeMs?: number;
  /** Optional agent/client identifier for additional uniqueness */
  agentId?: string;
}

/**
 * Generate a stable idempotency key for a payment attempt.
 *
 * The key is a hash of:
 * - Requirement ID
 * - Merchant identifier
 * - Amount
 * - Time bucket (to allow retry within the same hour)
 * - Optional agent ID
 *
 * This ensures that:
 * - Same payment attempt within the time window produces same key
 * - Different amounts or requirements produce different keys
 */
export async function generateIdempotencyKey(input: IdempotencyInput): Promise<string> {
  const bucketSize = input.bucketSizeMs ?? I402_DEFAULTS.IDEMPOTENCY_BUCKET_MS;
  const timestamp = input.timestamp ?? Date.now();
  const bucket = getTimeBucket(timestamp, bucketSize);

  const parts = [
    input.requirementId,
    input.payTo,
    input.amount,
    bucket.toString(),
  ];

  if (input.agentId) {
    parts.push(input.agentId);
  }

  const data = parts.join(":");
  const hash = await sha256(data);

  // Use first 24 bytes of hash (32 chars base64url) for reasonable uniqueness
  return `i402_${base64urlEncode(hash.slice(0, 24))}`;
}

/**
 * Create a simple idempotency key from requirement ID and amount.
 * Less collision-resistant than generateIdempotencyKey but synchronous.
 */
export function simpleIdempotencyKey(requirementId: string, amount: string): string {
  // Use a simple combination for cases where async is not desired
  const timestamp = Date.now();
  const bucket = getTimeBucket(timestamp, I402_DEFAULTS.IDEMPOTENCY_BUCKET_MS);
  return `i402_${requirementId.slice(0, 8)}_${amount}_${bucket}`;
}
