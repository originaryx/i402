import { describe, it, expect, beforeAll } from "vitest";
import {
  buildProofPayload,
  signProof,
  verifyProof,
  extractProofPayload,
  isSuccessfulProof,
  isFailedProof,
  generateKeyPair,
  type I402KeyPair,
} from "../src/index.js";

describe("proof", () => {
  let keyPair: I402KeyPair;

  beforeAll(async () => {
    keyPair = await generateKeyPair("test-key");
  });

  const validInput = {
    requirementId: "019234ab-7def-7000-8000-000000000001",
    provider: "razorpay",
    providerPaymentId: "pay_ABC123",
    status: "captured" as const,
    amountPaid: "50000",
    paidAt: "2024-01-15T10:30:00.000Z",
    idempotencyKey: "i402_test_123",
  };

  describe("buildProofPayload", () => {
    it("should build a valid proof payload", () => {
      const payload = buildProofPayload(validInput);

      expect(payload.requirementId).toBe(validInput.requirementId);
      expect(payload.provider).toBe(validInput.provider);
      expect(payload.providerPaymentId).toBe(validInput.providerPaymentId);
      expect(payload.status).toBe("captured");
      expect(payload.amountPaid).toBe("50000");
      expect(payload.currency).toBe("INR");
      expect(payload.paidAt).toBe(validInput.paidAt);
      expect(payload.idempotencyKey).toBe(validInput.idempotencyKey);
    });

    it("should accept Date object for paidAt", () => {
      const date = new Date("2024-01-15T10:30:00.000Z");
      const payload = buildProofPayload({ ...validInput, paidAt: date });

      expect(payload.paidAt).toBe("2024-01-15T10:30:00.000Z");
    });

    it("should include metadata when provided", () => {
      const payload = buildProofPayload({
        ...validInput,
        method: "upi",
        vpa: "user@upi",
      });

      expect(payload.metadata?.method).toBe("upi");
      expect(payload.metadata?.vpa).toBe("user@upi");
    });

    it("should convert numeric amount to string", () => {
      const payload = buildProofPayload({ ...validInput, amountPaid: 50000 });

      expect(payload.amountPaid).toBe("50000");
    });
  });

  describe("signProof and verifyProof", () => {
    it("should sign and verify a proof", async () => {
      const payload = buildProofPayload(validInput);
      const proof = await signProof(payload, keyPair);

      expect(proof.signature).toBeDefined();
      expect(proof.signatureAlg).toBe("EdDSA");
      expect(proof.requirementId).toBe(validInput.requirementId);

      const isValid = await verifyProof(proof, keyPair.publicKey);
      expect(isValid).toBe(true);
    });

    it("should fail verification with wrong public key", async () => {
      const payload = buildProofPayload(validInput);
      const proof = await signProof(payload, keyPair);

      const wrongKeyPair = await generateKeyPair("wrong-key");
      const isValid = await verifyProof(proof, wrongKeyPair.publicKey);

      expect(isValid).toBe(false);
    });

    it("should fail verification if proof is tampered", async () => {
      const payload = buildProofPayload(validInput);
      const proof = await signProof(payload, keyPair);

      const tamperedProof = { ...proof, amountPaid: "99999" };
      const isValid = await verifyProof(tamperedProof, keyPair.publicKey);

      expect(isValid).toBe(false);
    });
  });

  describe("extractProofPayload", () => {
    it("should extract payload without signature", async () => {
      const payload = buildProofPayload(validInput);
      const proof = await signProof(payload, keyPair);

      const extracted = extractProofPayload(proof);

      expect(extracted.requirementId).toBe(validInput.requirementId);
      expect((extracted as Record<string, unknown>).signature).toBeUndefined();
      expect((extracted as Record<string, unknown>).signatureAlg).toBeUndefined();
    });
  });

  describe("isSuccessfulProof", () => {
    it("should return true for captured status", () => {
      const payload = buildProofPayload(validInput);
      expect(isSuccessfulProof(payload)).toBe(true);
    });

    it("should return true for authorized status", () => {
      const payload = buildProofPayload({ ...validInput, status: "authorized" });
      expect(isSuccessfulProof(payload)).toBe(true);
    });

    it("should return false for failed status", () => {
      const payload = buildProofPayload({ ...validInput, status: "failed" });
      expect(isSuccessfulProof(payload)).toBe(false);
    });
  });

  describe("isFailedProof", () => {
    it("should return true for failed status", () => {
      const payload = buildProofPayload({ ...validInput, status: "failed" });
      expect(isFailedProof(payload)).toBe(true);
    });

    it("should return false for captured status", () => {
      const payload = buildProofPayload(validInput);
      expect(isFailedProof(payload)).toBe(false);
    });
  });
});
