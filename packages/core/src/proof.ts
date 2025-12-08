import type {
  I402PaymentProof,
  I402PaymentProofPayload,
  I402KeyPair,
  PaymentStatus,
  PaymentMethod,
} from "./types.js";
import { signCompactJWS, verifyCompactJWS } from "./crypto/jws.js";
import { isValidI402PaymentProofPayload, I402ValidationError } from "./validation.js";

/**
 * Input for building a proof payload
 */
export interface BuildProofPayloadInput {
  /** Requirement ID this payment satisfies */
  requirementId: string;
  /** Provider that processed the payment */
  provider: string;
  /** Provider's payment ID */
  providerPaymentId: string;
  /** Payment status */
  status: PaymentStatus;
  /** Amount paid in paise */
  amountPaid: string | number | bigint;
  /** Payment timestamp (ISO 8601 or Date) */
  paidAt: string | Date;
  /** Idempotency key */
  idempotencyKey: string;
  /** Payment method */
  method?: PaymentMethod;
  /** UPI VPA if applicable */
  vpa?: string;
  /** Last 4 digits of card if applicable */
  last4?: string;
  /** Bridged payment ID for cross-border (future) */
  bridgedPaymentId?: string;
}

/**
 * Build a proof payload (without signature)
 */
export function buildProofPayload(input: BuildProofPayloadInput): I402PaymentProofPayload {
  const paidAt = input.paidAt instanceof Date ? input.paidAt.toISOString() : input.paidAt;

  const payload: I402PaymentProofPayload = {
    requirementId: input.requirementId,
    provider: input.provider,
    providerPaymentId: input.providerPaymentId,
    status: input.status,
    amountPaid: String(input.amountPaid),
    currency: "INR",
    paidAt,
    idempotencyKey: input.idempotencyKey,
    ...(input.bridgedPaymentId && { bridgedPaymentId: input.bridgedPaymentId }),
    metadata: {
      ...(input.method && { method: input.method }),
      ...(input.vpa && { vpa: input.vpa }),
      ...(input.last4 && { last4: input.last4 }),
    },
  };

  // Remove empty metadata
  if (Object.keys(payload.metadata ?? {}).length === 0) {
    delete (payload as Record<string, unknown>).metadata;
  }

  if (!isValidI402PaymentProofPayload(payload)) {
    throw new I402ValidationError("Invalid proof payload", payload);
  }

  return payload;
}

/**
 * Sign a proof payload to create a complete proof
 */
export async function signProof(
  payload: I402PaymentProofPayload,
  keyPair: I402KeyPair
): Promise<I402PaymentProof> {
  const signature = await signCompactJWS(payload as Record<string, unknown>, keyPair.privateKey, {
    kid: keyPair.kid,
    typ: "i402-proof+jwt",
  });

  return {
    ...payload,
    signature,
    signatureAlg: "EdDSA",
  };
}

/**
 * Verify a proof signature
 */
export async function verifyProof(
  proof: I402PaymentProof,
  publicKey: Uint8Array
): Promise<boolean> {
  const result = await verifyCompactJWS(proof.signature, publicKey);

  if (!result.valid || !result.payload) {
    return false;
  }

  // Verify the payload matches the proof
  return (
    result.payload.requirementId === proof.requirementId &&
    result.payload.provider === proof.provider &&
    result.payload.providerPaymentId === proof.providerPaymentId &&
    result.payload.status === proof.status &&
    result.payload.amountPaid === proof.amountPaid &&
    result.payload.currency === proof.currency &&
    result.payload.paidAt === proof.paidAt &&
    result.payload.idempotencyKey === proof.idempotencyKey
  );
}

/**
 * Extract the payload from a proof (stripping signature)
 */
export function extractProofPayload(proof: I402PaymentProof): I402PaymentProofPayload {
  const { signature: _signature, signatureAlg: _signatureAlg, ...payload } = proof;
  return payload;
}

/**
 * Check if a proof represents a successful payment
 */
export function isSuccessfulProof(proof: I402PaymentProof | I402PaymentProofPayload): boolean {
  return proof.status === "captured" || proof.status === "authorized";
}

/**
 * Check if a proof has failed
 */
export function isFailedProof(proof: I402PaymentProof | I402PaymentProofPayload): boolean {
  return proof.status === "failed";
}
