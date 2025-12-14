import type { I402PaymentProof, I402Receipt, I402Requirement } from "@i402/core";
import type { ProviderRegistry, ReplayCache, Logger } from "@i402/node";

/**
 * Verification status for a payment proof
 */
export type VerificationStatus = "valid" | "invalid" | "pending";

/**
 * Settlement status for a payment
 */
export type SettlementStatus = "settled" | "pending" | "failed";

/**
 * Result of a verify operation
 */
export interface VerifyResult {
  /** Verification status */
  status: VerificationStatus;
  /** Reason code for the status */
  reason?: string;
  /** The verified proof (if valid) */
  proof?: I402PaymentProof;
  /** Additional details */
  details?: Record<string, unknown>;
}

/**
 * Result of a settle operation
 */
export interface SettleResult {
  /** Settlement status */
  status: SettlementStatus;
  /** Generated receipt ID (if settled) */
  receiptId?: string;
  /** The receipt (if settled and available) */
  receipt?: I402Receipt;
  /** Reason code for the status */
  reason?: string;
  /** Additional details */
  details?: Record<string, unknown>;
}

/**
 * Input for verify operation
 */
export interface VerifyInput {
  /** The payment proof to verify */
  proof: I402PaymentProof;
  /** The original requirement (optional, for validation) */
  requirement?: I402Requirement;
  /** Skip signature verification (for already-verified proofs) */
  skipSignatureVerification?: boolean;
}

/**
 * Input for settle operation
 */
export interface SettleInput {
  /** The payment proof to settle */
  proof: I402PaymentProof;
  /** The original requirement */
  requirement: I402Requirement;
  /** Force settlement even if already settled (idempotent) */
  force?: boolean;
}

/**
 * Storage interface for facilitator
 */
export interface FacilitatorStorage {
  /**
   * Find a requirement by ID
   */
  findRequirement(requirementId: string): Promise<I402Requirement | null>;

  /**
   * Find an existing receipt for a requirement
   */
  findReceipt(requirementId: string): Promise<I402Receipt | null>;

  /**
   * Save a receipt
   */
  saveReceipt(receipt: I402Receipt): Promise<void>;

  /**
   * Check if a payment is already settled
   */
  isSettled(requirementId: string): Promise<boolean>;

  /**
   * Mark a requirement as settled
   */
  markSettled(requirementId: string, receiptId: string): Promise<void>;
}

/**
 * Key pair provider for signing receipts
 */
export interface FacilitatorKeyPairProvider {
  /**
   * Get the key pair for signing
   */
  getKeyPair(): Promise<{
    privateKey: Uint8Array;
    publicKey: Uint8Array;
    kid?: string;
  }>;

  /**
   * Get the issuer identifier
   */
  getIssuer(): string;
}

/**
 * Configuration for the facilitator
 */
export interface FacilitatorConfig {
  /** Provider registry for payment verification */
  providers: ProviderRegistry;

  /** Storage for requirements and receipts */
  storage: FacilitatorStorage;

  /** Key pair provider for signing receipts */
  keyPairProvider: FacilitatorKeyPairProvider;

  /** Replay cache for idempotency (optional) */
  replayCache?: ReplayCache;

  /** Logger (optional) */
  logger?: Logger;

  /** Receipt TTL in seconds (default: 300) */
  receiptTtlSeconds?: number;

  /**
   * Public key for verifying incoming proofs
   * If not provided, signature verification is skipped
   */
  proofPublicKey?: Uint8Array;
}

/**
 * The facilitator interface
 */
export interface Facilitator {
  /**
   * Verify a payment proof
   *
   * Returns:
   * - valid: Proof is cryptographically valid and payment is confirmed
   * - invalid: Proof is invalid (bad signature, mismatched data, etc.)
   * - pending: Payment is still processing (common with UPI async flows)
   */
  verify(input: VerifyInput): Promise<VerifyResult>;

  /**
   * Settle a payment and generate a receipt
   *
   * Returns:
   * - settled: Payment is settled, receipt generated
   * - pending: Settlement in progress (webhook finalization needed)
   * - failed: Settlement failed
   */
  settle(input: SettleInput): Promise<SettleResult>;
}
