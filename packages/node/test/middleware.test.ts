import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildI402Requirement,
  base64urlEncode,
  base64urlDecode,
  generateKeyPair,
  signProof,
  buildProofPayload,
  extractProofPayload,
} from "@i402/core";
import {
  i402Middleware,
  encodeProofHeader,
  encodeChallengeHeader,
  X402_HEADERS,
  type I402Request,
  type I402Response,
} from "../src/index.js";

// Mock Express request/response
function createMockRequest(headers: Record<string, string> = {}): I402Request {
  return {
    headers,
  } as I402Request;
}

function createMockResponse(): I402Response & {
  _status: number;
  _json: unknown;
  _headers: Record<string, string>;
} {
  const res = {
    _status: 0,
    _json: null as unknown,
    _headers: {} as Record<string, string>,
    status(code: number) {
      this._status = code;
      return this;
    },
    json(body: unknown) {
      this._json = body;
      return this;
    },
    setHeader(name: string, value: string) {
      this._headers[name] = value;
      return this;
    },
    getHeader(name: string) {
      return this._headers[name];
    },
  } as I402Response & {
    _status: number;
    _json: unknown;
    _headers: Record<string, string>;
  };

  return res;
}

describe("i402Middleware", () => {
  it("should extract proof header", () => {
    const middleware = i402Middleware();

    const proof = {
      requirementId: "req-123",
      provider: "mock",
      providerPaymentId: "pay-456",
      status: "captured",
      amountPaid: "50000",
      currency: "INR",
      paidAt: new Date().toISOString(),
      idempotencyKey: "key-789",
      signature: "sig",
      signatureAlg: "EdDSA",
    };

    const encodedProof = encodeProofHeader(proof as any);

    const req = createMockRequest({
      "x-i402-proof": encodedProof,
    });
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.i402ProofRaw).toBe(encodedProof);
    expect(req.i402Proof).toBeDefined();
    expect(req.i402Proof?.requirementId).toBe("req-123");
  });

  it("should add i402PaymentRequired helper", () => {
    const middleware = i402Middleware();

    const req = createMockRequest();
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(res.i402PaymentRequired).toBeDefined();

    const requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
    });

    res.i402PaymentRequired([requirement]);

    expect(res._status).toBe(402);
    expect(res._json).toBeDefined();
    expect((res._json as any).x402Version).toBe(1);
    expect((res._json as any).accepts).toHaveLength(1);
  });

  it("should handle custom header name", () => {
    const middleware = i402Middleware({ proofHeaderName: "x-custom-proof" });

    const proof = { test: "data" };
    const encoded = Buffer.from(JSON.stringify(proof)).toString("base64url");

    const req = createMockRequest({
      "x-custom-proof": encoded,
    });
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(req.i402ProofRaw).toBe(encoded);
  });

  it("should handle missing proof header", () => {
    const middleware = i402Middleware();

    const req = createMockRequest();
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.i402Proof).toBeUndefined();
    expect(req.i402ProofRaw).toBeUndefined();
  });

  it("should handle invalid proof JSON", () => {
    const middleware = i402Middleware();

    const req = createMockRequest({
      "x-i402-proof": "invalid-base64!@#$",
    });
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.i402ProofRaw).toBe("invalid-base64!@#$");
    expect(req.i402Proof).toBeUndefined();
  });

  it("should skip parsing when parseProof is false", () => {
    const middleware = i402Middleware({ parseProof: false });

    const proof = { test: "data" };
    const encoded = Buffer.from(JSON.stringify(proof)).toString("base64url");

    const req = createMockRequest({
      "x-i402-proof": encoded,
    });
    const res = createMockResponse();
    const next = vi.fn();

    middleware(req, res, next);

    expect(req.i402ProofRaw).toBe(encoded);
    expect(req.i402Proof).toBeUndefined();
  });
});

describe("encodeProofHeader", () => {
  it("should encode proof as base64url", () => {
    const proof = {
      requirementId: "req-123",
      provider: "mock",
      providerPaymentId: "pay-456",
      status: "captured",
      amountPaid: "50000",
      currency: "INR",
      paidAt: "2024-01-15T10:30:00.000Z",
      idempotencyKey: "key-789",
      signature: "sig",
      signatureAlg: "EdDSA",
    } as any;

    const encoded = encodeProofHeader(proof);

    // Should be valid base64url
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);

    // Should be decodable
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString());
    expect(decoded.requirementId).toBe("req-123");
  });
});

describe("x402 v2 header interop", () => {
  const requirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    provider: "razorpay",
    scheme: "upi",
  });

  describe("X402_HEADERS", () => {
    it("should export correct header names", () => {
      expect(X402_HEADERS.PAYMENT_REQUIRED).toBe("Payment-Required");
      expect(X402_HEADERS.PAYMENT_RESPONSE).toBe("Payment-Response");
      expect(X402_HEADERS.PAYMENT_SIGNATURE).toBe("Payment-Signature");
      expect(X402_HEADERS.LEGACY_PROOF).toBe("X-I402-PROOF");
    });
  });

  describe("encodeChallengeHeader", () => {
    it("should encode requirements as base64url JSON", () => {
      const encoded = encodeChallengeHeader([requirement]);

      // Should be valid base64url
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);

      // Should be decodable
      const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString());
      expect(decoded.x402Version).toBe(2);
      expect(decoded.accepts).toHaveLength(1);
      expect(decoded.accepts[0].scheme).toBe("i402:upi");
    });
  });

  describe("i402PaymentRequired with headers", () => {
    it("should emit Payment-Required header by default", () => {
      const middleware = i402Middleware();

      const req = createMockRequest();
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);
      res.i402PaymentRequired([requirement]);

      expect(res._status).toBe(402);
      expect(res._headers[X402_HEADERS.PAYMENT_REQUIRED]).toBeDefined();

      // Decode and verify
      const decoded = JSON.parse(
        Buffer.from(res._headers[X402_HEADERS.PAYMENT_REQUIRED], "base64url").toString()
      );
      expect(decoded.x402Version).toBe(2);
      expect(decoded.accepts).toHaveLength(1);
    });

    it("should not emit Payment-Required header when disabled", () => {
      const middleware = i402Middleware({ emitChallengeHeaders: false });

      const req = createMockRequest();
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);
      res.i402PaymentRequired([requirement]);

      expect(res._status).toBe(402);
      expect(res._headers[X402_HEADERS.PAYMENT_REQUIRED]).toBeUndefined();
      expect(res._json).toBeDefined();
    });

    it("should always emit JSON body", () => {
      const middleware = i402Middleware();

      const req = createMockRequest();
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);
      res.i402PaymentRequired([requirement]);

      expect((res._json as any).x402Version).toBe(1);
      expect((res._json as any).accepts).toHaveLength(1);
    });
  });

  describe("proof extraction from v2 headers", () => {
    async function createV2ProofHeaders() {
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
      const proof = await signProof(payload, keyPair);

      // Encode payload without signature fields
      const payloadWithoutSig = extractProofPayload(proof);
      const response = base64urlEncode(JSON.stringify(payloadWithoutSig));

      return {
        proof,
        headers: {
          "payment-response": response,
          "payment-signature": proof.signature,
        },
      };
    }

    it("should extract proof from v2 headers", async () => {
      const middleware = i402Middleware();
      const { proof, headers } = await createV2ProofHeaders();

      const req = createMockRequest(headers);
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.i402ProofSource).toBe("v2");
      expect(req.i402Proof).toBeDefined();
      expect(req.i402Proof?.requirementId).toBe(requirement.id);
      expect(req.i402Proof?.signature).toBe(proof.signature);
    });

    it("should store raw v2 headers", async () => {
      const middleware = i402Middleware();
      const { headers } = await createV2ProofHeaders();

      const req = createMockRequest(headers);
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      expect(req.i402PaymentResponse).toBe(headers["payment-response"]);
      expect(req.i402PaymentSignature).toBe(headers["payment-signature"]);
    });

    it("should prefer v2 headers over legacy header", async () => {
      const middleware = i402Middleware();
      const { headers } = await createV2ProofHeaders();

      // Add a different proof in the legacy header
      const legacyProof = {
        requirementId: "different-req",
        provider: "legacy",
        providerPaymentId: "legacy-456",
        status: "captured",
        amountPaid: "99999",
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "legacy-key",
        signature: "legacy-sig",
        signatureAlg: "EdDSA",
      };
      const legacyEncoded = encodeProofHeader(legacyProof as any);

      const req = createMockRequest({
        ...headers,
        "x-i402-proof": legacyEncoded,
      });
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      // Should use v2 headers, not legacy
      expect(req.i402ProofSource).toBe("v2");
      expect(req.i402Proof?.requirementId).toBe(requirement.id);
    });

    it("should fallback to legacy header when v2 not present", () => {
      const middleware = i402Middleware();

      const legacyProof = {
        requirementId: "legacy-req",
        provider: "mock",
        providerPaymentId: "pay-456",
        status: "captured",
        amountPaid: "50000",
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "key-789",
        signature: "sig",
        signatureAlg: "EdDSA",
      };
      const encoded = encodeProofHeader(legacyProof as any);

      const req = createMockRequest({ "x-i402-proof": encoded });
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      expect(req.i402ProofSource).toBe("legacy");
      expect(req.i402Proof?.requirementId).toBe("legacy-req");
    });

    it("should not use legacy header when disabled", () => {
      const middleware = i402Middleware({ acceptLegacyProofHeader: false });

      const legacyProof = {
        requirementId: "legacy-req",
        provider: "mock",
        providerPaymentId: "pay-456",
        status: "captured",
        amountPaid: "50000",
        currency: "INR",
        paidAt: new Date().toISOString(),
        idempotencyKey: "key-789",
        signature: "sig",
        signatureAlg: "EdDSA",
      };
      const encoded = encodeProofHeader(legacyProof as any);

      const req = createMockRequest({ "x-i402-proof": encoded });
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      expect(req.i402ProofSource).toBe("none");
      expect(req.i402Proof).toBeUndefined();
    });

    it("should require both Payment-Response and Payment-Signature", async () => {
      const middleware = i402Middleware();
      const { headers } = await createV2ProofHeaders();

      // Only provide Payment-Response
      const req = createMockRequest({
        "payment-response": headers["payment-response"],
      });
      const res = createMockResponse();
      const next = vi.fn();

      middleware(req, res, next);

      expect(req.i402ProofSource).toBe("none");
      expect(req.i402Proof).toBeUndefined();
    });
  });
});
