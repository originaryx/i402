import { describe, it, expect, beforeEach } from "vitest";
import {
  buildI402Requirement,
  buildProofPayload,
  signProof,
  generateKeyPair,
  type I402Requirement,
  type I402PaymentProof,
} from "@i402/core";
import { createProviderRegistry, createInMemoryReplayCache } from "@i402/node";
import {
  createFacilitator,
  createInMemoryFacilitatorStorage,
  createSimpleKeyPairProvider,
} from "../src/index.js";

describe("facilitator", () => {
  let requirement: I402Requirement;
  let validProof: I402PaymentProof;
  let keyPair: { privateKey: Uint8Array; publicKey: Uint8Array; kid: string };

  beforeEach(async () => {
    // Generate test keys
    keyPair = await generateKeyPair("test-key");

    // Create test requirement
    requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
      provider: "mock",
      scheme: "upi",
    });

    // Create valid proof
    const proofPayload = buildProofPayload({
      requirementId: requirement.id,
      provider: "mock",
      providerPaymentId: "pay-123",
      status: "captured",
      amountPaid: 50000,
      currency: "INR",
      paidAt: new Date().toISOString(),
      idempotencyKey: "idem-" + Date.now(),
    });
    validProof = await signProof(proofPayload, keyPair);
  });

  describe("verify", () => {
    it("should verify a valid captured proof", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
        proofPublicKey: keyPair.publicKey,
      });

      const result = await facilitator.verify({
        proof: validProof,
        requirement,
      });

      expect(result.status).toBe("valid");
      expect(result.proof).toBeDefined();
    });

    it("should reject a failed proof", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const failedPayload = buildProofPayload({
        requirementId: requirement.id,
        provider: "mock",
        providerPaymentId: "pay-failed",
        status: "failed",
        amountPaid: 50000,
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "idem-failed",
      });
      const failedProof = await signProof(failedPayload, keyPair);

      const result = await facilitator.verify({
        proof: failedProof,
        requirement,
      });

      expect(result.status).toBe("invalid");
      expect(result.reason).toBe("payment_failed");
    });

    it("should accept authorized proof as valid", async () => {
      // In i402, "authorized" is considered a successful status alongside "captured"
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const authorizedPayload = buildProofPayload({
        requirementId: requirement.id,
        provider: "mock",
        providerPaymentId: "pay-auth",
        status: "authorized",
        amountPaid: 50000,
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "idem-auth",
      });
      const authorizedProof = await signProof(authorizedPayload, keyPair);

      const result = await facilitator.verify({
        proof: authorizedProof,
        requirement,
      });

      // Authorized is considered valid (not pending) in i402
      expect(result.status).toBe("valid");
    });

    it("should reject proof with mismatched requirement ID", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const differentRequirement = buildI402Requirement({
        amountPaise: 50000,
        resource: "/api/other",
        payTo: "merchant_123",
        callback: "https://example.com/callback",
      });

      const result = await facilitator.verify({
        proof: validProof,
        requirement: differentRequirement,
      });

      expect(result.status).toBe("invalid");
      expect(result.reason).toBe("requirement_mismatch");
    });

    it("should reject proof with insufficient amount", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const lowAmountPayload = buildProofPayload({
        requirementId: requirement.id,
        provider: "mock",
        providerPaymentId: "pay-low",
        status: "captured",
        amountPaid: 10000, // Less than required 50000
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "idem-low",
      });
      const lowAmountProof = await signProof(lowAmountPayload, keyPair);

      const result = await facilitator.verify({
        proof: lowAmountProof,
        requirement,
      });

      expect(result.status).toBe("invalid");
      expect(result.reason).toBe("insufficient_amount");
    });

    it("should handle replay with caching", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const replayCache = createInMemoryReplayCache();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
        replayCache,
      });

      // First verification
      const result1 = await facilitator.verify({
        proof: validProof,
        requirement,
      });
      expect(result1.status).toBe("valid");

      // Second verification (should be cached)
      const result2 = await facilitator.verify({
        proof: validProof,
        requirement,
      });
      expect(result2.status).toBe("valid");
      expect(result2.reason).toBe("cached");
    });
  });

  describe("settle", () => {
    it("should settle a valid proof and generate receipt", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const result = await facilitator.settle({
        proof: validProof,
        requirement,
      });

      expect(result.status).toBe("settled");
      expect(result.receiptId).toBeDefined();
      expect(result.receipt).toBeDefined();
      expect(result.receipt?.requirement.id).toBe(requirement.id);
    });

    it("should return existing receipt for already settled", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      // First settlement
      const result1 = await facilitator.settle({
        proof: validProof,
        requirement,
      });
      expect(result1.status).toBe("settled");
      const firstReceiptId = result1.receiptId;

      // Second settlement (should return existing)
      const result2 = await facilitator.settle({
        proof: validProof,
        requirement,
      });
      expect(result2.status).toBe("settled");
      expect(result2.receiptId).toBe(firstReceiptId);
      expect(result2.reason).toBe("already_settled");
    });

    it("should fail settlement for invalid proof", async () => {
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const failedPayload = buildProofPayload({
        requirementId: requirement.id,
        provider: "mock",
        providerPaymentId: "pay-failed",
        status: "failed",
        amountPaid: 50000,
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "idem-failed",
      });
      const failedProof = await signProof(failedPayload, keyPair);

      const result = await facilitator.settle({
        proof: failedProof,
        requirement,
      });

      expect(result.status).toBe("failed");
      expect(result.reason).toBe("payment_failed");
    });

    it("should settle authorized proof successfully", async () => {
      // In i402, "authorized" is a valid status for settlement
      const storage = createInMemoryFacilitatorStorage();
      const facilitator = createFacilitator({
        providers: createProviderRegistry(),
        storage,
        keyPairProvider: createSimpleKeyPairProvider(keyPair, "test-issuer"),
      });

      const authorizedPayload = buildProofPayload({
        requirementId: requirement.id,
        provider: "mock",
        providerPaymentId: "pay-auth",
        status: "authorized",
        amountPaid: 50000,
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "idem-auth",
      });
      const authorizedProof = await signProof(authorizedPayload, keyPair);

      const result = await facilitator.settle({
        proof: authorizedProof,
        requirement,
      });

      // Authorized is settled successfully in i402
      expect(result.status).toBe("settled");
      expect(result.receipt).toBeDefined();
    });
  });

  describe("storage helpers", () => {
    it("should create in-memory storage", () => {
      const storage = createInMemoryFacilitatorStorage();

      expect(storage.findRequirement).toBeDefined();
      expect(storage.findReceipt).toBeDefined();
      expect(storage.saveReceipt).toBeDefined();
      expect(storage.isSettled).toBeDefined();
      expect(storage.markSettled).toBeDefined();
    });

    it("should create simple key pair provider", () => {
      const provider = createSimpleKeyPairProvider(keyPair, "test-issuer");

      expect(provider.getIssuer()).toBe("test-issuer");
    });
  });
});
