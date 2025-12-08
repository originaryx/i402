import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildI402Requirement, base64urlEncode } from "@i402/core";
import {
  i402Middleware,
  encodeProofHeader,
  type I402Request,
  type I402Response,
} from "../src/index.js";

// Mock Express request/response
function createMockRequest(headers: Record<string, string> = {}): I402Request {
  return {
    headers,
  } as I402Request;
}

function createMockResponse(): I402Response & { _status: number; _json: unknown } {
  const res = {
    _status: 0,
    _json: null as unknown,
    status(code: number) {
      this._status = code;
      return this;
    },
    json(body: unknown) {
      this._json = body;
      return this;
    },
  } as I402Response & { _status: number; _json: unknown };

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
