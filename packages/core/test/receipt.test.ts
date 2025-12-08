import { describe, it, expect, beforeAll, vi, afterEach } from "vitest";
import {
  buildReceiptPayload,
  signReceipt,
  verifyReceipt,
  isReceiptExpired,
  isReceiptValid,
  receiptMatchesRequirement,
  getReceiptTTL,
  buildI402Requirement,
  buildProofPayload,
  generateKeyPair,
  type I402KeyPair,
  type I402Requirement,
  type I402PaymentProofPayload,
} from "../src/index.js";

describe("receipt", () => {
  let keyPair: I402KeyPair;
  let requirement: I402Requirement;
  let proofPayload: I402PaymentProofPayload;

  beforeAll(async () => {
    keyPair = await generateKeyPair("test-key");

    requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
    });

    proofPayload = buildProofPayload({
      requirementId: requirement.id,
      provider: "razorpay",
      providerPaymentId: "pay_ABC123",
      status: "captured",
      amountPaid: "50000",
      paidAt: new Date().toISOString(),
      idempotencyKey: "i402_test_123",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("buildReceiptPayload", () => {
    it("should build a valid receipt payload", () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
      });

      expect(payload.requirement).toEqual(requirement);
      expect(payload.proof).toEqual(proofPayload);
      expect(payload.issuer).toBe("example.com");
      expect(payload.issuedAt).toBeDefined();
      expect(payload.expiresAt).toBeDefined();
    });

    it("should use provided issuedAt", () => {
      const issuedAt = "2024-01-15T10:30:00.000Z";
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt,
      });

      expect(payload.issuedAt).toBe(issuedAt);
    });

    it("should calculate expiresAt from TTL", () => {
      const issuedAt = new Date("2024-01-15T10:30:00.000Z");
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt,
        ttlSeconds: 60,
      });

      expect(payload.expiresAt).toBe("2024-01-15T10:31:00.000Z");
    });
  });

  describe("signReceipt and verifyReceipt", () => {
    it("should sign and verify a receipt", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
      });

      const receipt = await signReceipt(payload, keyPair);

      expect(receipt.id).toBeDefined();
      expect(receipt.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
      expect(receipt.signature).toBeDefined();
      expect(receipt.signatureAlg).toBe("EdDSA");

      const isValid = await verifyReceipt(receipt, keyPair.publicKey);
      expect(isValid).toBe(true);
    });

    it("should fail verification with wrong key", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
      });

      const receipt = await signReceipt(payload, keyPair);
      const wrongKeyPair = await generateKeyPair("wrong-key");

      const isValid = await verifyReceipt(receipt, wrongKeyPair.publicKey);
      expect(isValid).toBe(false);
    });
  });

  describe("isReceiptExpired", () => {
    it("should return false for valid receipt", () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        ttlSeconds: 300,
      });

      const receipt = {
        id: "test-id",
        ...payload,
        signature: "test",
        signatureAlg: "EdDSA" as const,
      };

      expect(isReceiptExpired(receipt)).toBe(false);
    });

    it("should return true for expired receipt", () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt: "2024-01-01T00:00:00.000Z",
        ttlSeconds: 60,
      });

      const receipt = {
        id: "test-id",
        ...payload,
        signature: "test",
        signatureAlg: "EdDSA" as const,
      };

      expect(isReceiptExpired(receipt)).toBe(true);
    });
  });

  describe("isReceiptValid", () => {
    it("should return true for valid, non-expired receipt", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        ttlSeconds: 300,
      });

      const receipt = await signReceipt(payload, keyPair);
      const isValid = await isReceiptValid(receipt, keyPair.publicKey);

      expect(isValid).toBe(true);
    });

    it("should return false for expired receipt", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt: "2024-01-01T00:00:00.000Z",
        ttlSeconds: 60,
      });

      const receipt = await signReceipt(payload, keyPair);
      const isValid = await isReceiptValid(receipt, keyPair.publicKey);

      expect(isValid).toBe(false);
    });
  });

  describe("receiptMatchesRequirement", () => {
    it("should return true when IDs match", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
      });

      const receipt = await signReceipt(payload, keyPair);

      expect(receiptMatchesRequirement(receipt, requirement.id)).toBe(true);
    });

    it("should return false when IDs do not match", async () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
      });

      const receipt = await signReceipt(payload, keyPair);

      expect(receiptMatchesRequirement(receipt, "different-id")).toBe(false);
    });
  });

  describe("getReceiptTTL", () => {
    it("should return remaining seconds", () => {
      const now = new Date("2024-01-15T10:30:00.000Z");
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt: now,
        ttlSeconds: 300,
      });

      const receipt = {
        id: "test-id",
        ...payload,
        signature: "test",
        signatureAlg: "EdDSA" as const,
      };

      // Check TTL at issued time
      expect(getReceiptTTL(receipt, now)).toBe(300);

      // Check TTL 60 seconds later
      const later = new Date("2024-01-15T10:31:00.000Z");
      expect(getReceiptTTL(receipt, later)).toBe(240);
    });

    it("should return 0 for expired receipt", () => {
      const payload = buildReceiptPayload({
        requirement,
        proof: proofPayload,
        issuer: "example.com",
        issuedAt: "2024-01-01T00:00:00.000Z",
        ttlSeconds: 60,
      });

      const receipt = {
        id: "test-id",
        ...payload,
        signature: "test",
        signatureAlg: "EdDSA" as const,
      };

      expect(getReceiptTTL(receipt)).toBe(0);
    });
  });
});
