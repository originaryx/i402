import {
  verifyProof,
  signReceipt,
  buildReceiptPayload,
  isSuccessfulProof,
  isFailedProof,
  I402_DEFAULTS,
  type I402Receipt,
  type I402Requirement,
} from "@i402/core";
import { noopLogger } from "@i402/node";
import type {
  Facilitator,
  FacilitatorConfig,
  FacilitatorStorage,
  FacilitatorKeyPairProvider,
  VerifyInput,
  VerifyResult,
  SettleInput,
  SettleResult,
} from "./types.js";

/**
 * Create a facilitator instance
 *
 * The facilitator provides x402-compatible verify/settle lifecycle endpoints
 * that map onto India's async payment settlement reality (UPI, etc.)
 */
export function createFacilitator(config: FacilitatorConfig): Facilitator {
  const {
    storage,
    keyPairProvider,
    replayCache,
    logger = noopLogger,
    receiptTtlSeconds = I402_DEFAULTS.RECEIPT_TTL_SECONDS,
    proofPublicKey,
  } = config;

  /**
   * Verify a payment proof
   */
  async function verify(input: VerifyInput): Promise<VerifyResult> {
    const { proof, requirement, skipSignatureVerification = false } = input;

    logger.debug("Verifying proof", { requirementId: proof.requirementId });

    // Check for failed status
    if (isFailedProof(proof)) {
      logger.info("Proof indicates failed payment", {
        requirementId: proof.requirementId,
        status: proof.status,
      });
      return {
        status: "invalid",
        reason: "payment_failed",
        proof,
        details: { paymentStatus: proof.status },
      };
    }

    // Verify signature if public key provided and not skipped
    if (proofPublicKey && !skipSignatureVerification) {
      try {
        const signatureValid = await verifyProof(proof, proofPublicKey);
        if (!signatureValid) {
          logger.warn("Proof signature verification failed", {
            requirementId: proof.requirementId,
          });
          return {
            status: "invalid",
            reason: "invalid_signature",
            proof,
          };
        }
      } catch (error) {
        logger.error("Error verifying proof signature", { error });
        return {
          status: "invalid",
          reason: "signature_verification_error",
          proof,
          details: { error: String(error) },
        };
      }
    }

    // Check replay if cache provided
    if (replayCache) {
      const cacheKey = `verify:${proof.idempotencyKey}`;
      const cached = await replayCache.get(cacheKey);
      if (cached) {
        logger.info("Replay detected for proof", {
          requirementId: proof.requirementId,
          idempotencyKey: proof.idempotencyKey,
        });
        // Return cached result as valid (idempotent)
        return {
          status: "valid",
          reason: "cached",
          proof,
          details: { cached: true },
        };
      }
    }

    // Validate against requirement if provided
    if (requirement) {
      if (proof.requirementId !== requirement.id) {
        logger.warn("Proof requirement ID mismatch", {
          proofRequirementId: proof.requirementId,
          requirementId: requirement.id,
        });
        return {
          status: "invalid",
          reason: "requirement_mismatch",
          proof,
        };
      }

      // Check amount
      const proofAmount = BigInt(proof.amountPaid);
      const requiredAmount = BigInt(requirement.maxAmountRequired);
      if (proofAmount < requiredAmount) {
        logger.warn("Proof amount less than required", {
          requirementId: proof.requirementId,
          proofAmount: proof.amountPaid,
          requiredAmount: requirement.maxAmountRequired,
        });
        return {
          status: "invalid",
          reason: "insufficient_amount",
          proof,
          details: {
            proofAmount: proof.amountPaid,
            requiredAmount: requirement.maxAmountRequired,
          },
        };
      }
    }

    // Check if payment is successful
    if (!isSuccessfulProof(proof)) {
      // Payment might still be processing (authorized but not captured)
      if (proof.status === "authorized") {
        logger.info("Proof is authorized but not captured", {
          requirementId: proof.requirementId,
        });
        return {
          status: "pending",
          reason: "awaiting_capture",
          proof,
        };
      }

      return {
        status: "pending",
        reason: "unknown_status",
        proof,
        details: { status: proof.status },
      };
    }

    // Cache successful verification
    if (replayCache) {
      const cacheKey = `verify:${proof.idempotencyKey}`;
      await replayCache.set(cacheKey, proof.requirementId, receiptTtlSeconds * 1000);
    }

    logger.info("Proof verified successfully", {
      requirementId: proof.requirementId,
    });

    return {
      status: "valid",
      proof,
    };
  }

  /**
   * Settle a payment and generate a receipt
   */
  async function settle(input: SettleInput): Promise<SettleResult> {
    const { proof, requirement, force = false } = input;

    logger.debug("Settling payment", { requirementId: proof.requirementId });

    // Check if already settled
    const alreadySettled = await storage.isSettled(requirement.id);
    if (alreadySettled && !force) {
      const existingReceipt = await storage.findReceipt(requirement.id);
      if (existingReceipt) {
        logger.info("Payment already settled", {
          requirementId: requirement.id,
          receiptId: existingReceipt.id,
        });
        return {
          status: "settled",
          receiptId: existingReceipt.id,
          receipt: existingReceipt,
          reason: "already_settled",
        };
      }
    }

    // Verify the proof first
    const verifyResult = await verify({
      proof,
      requirement,
      skipSignatureVerification: true, // Already verified or trusted
    });

    if (verifyResult.status === "invalid") {
      logger.warn("Cannot settle invalid proof", {
        requirementId: proof.requirementId,
        reason: verifyResult.reason,
      });
      return {
        status: "failed",
        reason: verifyResult.reason,
        details: verifyResult.details,
      };
    }

    if (verifyResult.status === "pending") {
      logger.info("Settlement pending - awaiting finalization", {
        requirementId: proof.requirementId,
        reason: verifyResult.reason,
      });
      return {
        status: "pending",
        reason: verifyResult.reason,
        details: verifyResult.details,
      };
    }

    // Check replay for settlement
    if (replayCache) {
      const cacheKey = `settle:${proof.idempotencyKey}`;
      const cached = await replayCache.get(cacheKey);
      if (cached) {
        const existingReceipt = await storage.findReceipt(requirement.id);
        if (existingReceipt) {
          logger.info("Settlement replay - returning cached receipt", {
            requirementId: requirement.id,
            receiptId: existingReceipt.id,
          });
          return {
            status: "settled",
            receiptId: existingReceipt.id,
            receipt: existingReceipt,
            reason: "cached",
          };
        }
      }
    }

    // Generate receipt
    try {
      const keyPair = await keyPairProvider.getKeyPair();
      const issuer = keyPairProvider.getIssuer();

      // Build receipt payload
      const receiptPayload = buildReceiptPayload({
        requirement,
        proof: {
          requirementId: proof.requirementId,
          provider: proof.provider,
          providerPaymentId: proof.providerPaymentId,
          status: proof.status,
          amountPaid: proof.amountPaid,
          currency: proof.currency,
          paidAt: proof.paidAt,
          idempotencyKey: proof.idempotencyKey,
          metadata: proof.metadata,
        },
        issuer,
        ttlSeconds: receiptTtlSeconds,
      });

      // Sign receipt
      const receipt = await signReceipt(receiptPayload, {
        privateKey: keyPair.privateKey,
        publicKey: keyPair.publicKey,
        kid: keyPair.kid ?? "default",
      });

      // Save receipt
      await storage.saveReceipt(receipt);
      await storage.markSettled(requirement.id, receipt.id);

      // Cache settlement
      if (replayCache) {
        const cacheKey = `settle:${proof.idempotencyKey}`;
        await replayCache.set(cacheKey, receipt.id, receiptTtlSeconds * 1000);
      }

      logger.info("Payment settled successfully", {
        requirementId: requirement.id,
        receiptId: receipt.id,
      });

      return {
        status: "settled",
        receiptId: receipt.id,
        receipt,
      };
    } catch (error) {
      logger.error("Error generating receipt", { error });
      return {
        status: "failed",
        reason: "receipt_generation_error",
        details: { error: String(error) },
      };
    }
  }

  return {
    verify,
    settle,
  };
}

/**
 * Create an in-memory storage adapter for testing
 */
export function createInMemoryFacilitatorStorage(): FacilitatorStorage {
  const requirements = new Map<string, I402Requirement>();
  const receipts = new Map<string, I402Receipt>();
  const settled = new Set<string>();

  return {
    async findRequirement(requirementId: string) {
      return requirements.get(requirementId) ?? null;
    },

    async findReceipt(requirementId: string) {
      for (const receipt of receipts.values()) {
        if (receipt.requirement.id === requirementId) {
          return receipt;
        }
      }
      return null;
    },

    async saveReceipt(receipt: I402Receipt) {
      receipts.set(receipt.id, receipt);
    },

    async isSettled(requirementId: string) {
      return settled.has(requirementId);
    },

    async markSettled(requirementId: string, _receiptId: string) {
      settled.add(requirementId);
    },

    // Helpers for testing
    _setRequirement(requirement: I402Requirement) {
      requirements.set(requirement.id, requirement);
    },

    _getReceipts() {
      return Array.from(receipts.values());
    },

    _clear() {
      requirements.clear();
      receipts.clear();
      settled.clear();
    },
  } as FacilitatorStorage & {
    _setRequirement: (req: I402Requirement) => void;
    _getReceipts: () => I402Receipt[];
    _clear: () => void;
  };
}

/**
 * Create a simple key pair provider for testing
 */
export function createSimpleKeyPairProvider(
  keyPair: { privateKey: Uint8Array; publicKey: Uint8Array; kid?: string },
  issuer: string
): FacilitatorKeyPairProvider {
  return {
    async getKeyPair() {
      return keyPair;
    },
    getIssuer() {
      return issuer;
    },
  };
}
