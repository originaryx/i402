import { describe, it, expect } from "vitest";
import { buildI402Requirement, generateKeyPair, signProof, buildProofPayload } from "@i402/core";
import {
  encodeProofHeader,
  encodeProofHeaderLegacy,
  encodeProofHeadersV2,
  setProofHeaders,
  X402_HEADERS,
} from "../src/index.js";

describe("agent x402 v2 header interop", () => {
  const requirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    provider: "razorpay",
    scheme: "upi",
  });

  async function createSignedProof() {
    const keyPair = await generateKeyPair("test-key");
    const payload = buildProofPayload({
      requirementId: requirement.id,
      provider: "mock",
      providerPaymentId: "pay-123",
      status: "captured",
      amountPaid: 50000,
      currency: "INR",
      paidAt: new Date().toISOString(),
      idempotencyKey: "idem-456",
    });
    return signProof(payload, keyPair);
  }

  describe("encodeProofHeader (legacy)", () => {
    it("should encode proof as base64url JSON", async () => {
      const proof = await createSignedProof();
      const encoded = encodeProofHeader(proof);

      // Should be valid base64url
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);

      // Should be decodable
      const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString());
      expect(decoded.requirementId).toBe(requirement.id);
      expect(decoded.signature).toBeDefined();
      expect(decoded.signatureAlg).toBe("EdDSA");
    });

    it("should be equivalent to encodeProofHeaderLegacy", async () => {
      const proof = await createSignedProof();
      const legacy = encodeProofHeaderLegacy(proof);
      const regular = encodeProofHeader(proof);

      expect(legacy).toBe(regular);
    });
  });

  describe("encodeProofHeadersV2", () => {
    it("should separate payload and signature", async () => {
      const proof = await createSignedProof();
      const { response, signature } = encodeProofHeadersV2(proof);

      // Response should be base64url
      expect(response).toMatch(/^[A-Za-z0-9_-]+$/);

      // Signature should be compact JWS format
      expect(signature).toContain(".");

      // Decoded response should NOT contain signature fields
      const decoded = JSON.parse(Buffer.from(response, "base64url").toString());
      expect(decoded.requirementId).toBe(requirement.id);
      expect(decoded.signature).toBeUndefined();
      expect(decoded.signatureAlg).toBeUndefined();

      // Signature should be the original JWS
      expect(signature).toBe(proof.signature);
    });

    it("should preserve all payload fields", async () => {
      const proof = await createSignedProof();
      const { response } = encodeProofHeadersV2(proof);

      const decoded = JSON.parse(Buffer.from(response, "base64url").toString());

      expect(decoded.requirementId).toBe(requirement.id);
      expect(decoded.provider).toBe("mock");
      expect(decoded.providerPaymentId).toBe("pay-123");
      expect(decoded.status).toBe("captured");
      expect(decoded.amountPaid).toBe("50000");
      expect(decoded.currency).toBe("INR");
      expect(decoded.idempotencyKey).toBe("idem-456");
    });
  });

  describe("setProofHeaders", () => {
    it("should set v2 headers by default", async () => {
      const proof = await createSignedProof();
      const headers = new Headers();

      setProofHeaders(headers, proof);

      expect(headers.get(X402_HEADERS.PAYMENT_RESPONSE)).toBeDefined();
      expect(headers.get(X402_HEADERS.PAYMENT_SIGNATURE)).toBeDefined();
      expect(headers.get(X402_HEADERS.LEGACY_PROOF)).toBeNull();
    });

    it("should set legacy header when preferV2 is false", async () => {
      const proof = await createSignedProof();
      const headers = new Headers();

      setProofHeaders(headers, proof, { preferV2: false });

      expect(headers.get(X402_HEADERS.PAYMENT_RESPONSE)).toBeNull();
      expect(headers.get(X402_HEADERS.PAYMENT_SIGNATURE)).toBeNull();
      expect(headers.get(X402_HEADERS.LEGACY_PROOF)).toBeDefined();
    });

    it("should set both headers when includeLegacy is true", async () => {
      const proof = await createSignedProof();
      const headers = new Headers();

      setProofHeaders(headers, proof, { preferV2: true, includeLegacy: true });

      expect(headers.get(X402_HEADERS.PAYMENT_RESPONSE)).toBeDefined();
      expect(headers.get(X402_HEADERS.PAYMENT_SIGNATURE)).toBeDefined();
      expect(headers.get(X402_HEADERS.LEGACY_PROOF)).toBeDefined();
    });

    it("should return the same Headers object", async () => {
      const proof = await createSignedProof();
      const headers = new Headers();
      headers.set("Existing-Header", "value");

      const result = setProofHeaders(headers, proof);

      expect(result).toBe(headers);
      expect(result.get("Existing-Header")).toBe("value");
    });
  });
});
