import { describe, it, expect } from "vitest";
import {
  buildI402Requirement,
  toHttp402Body,
  parseI402FromAccepts,
  hasI402Options,
  I402_SCHEMES,
  I402_NETWORKS,
  I402_VERSION,
  I402ValidationError,
} from "../src/index.js";

describe("buildI402Requirement", () => {
  const validInput = {
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    description: "Test report",
    provider: "razorpay",
  };

  it("should build a valid UPI requirement with defaults", () => {
    const req = buildI402Requirement(validInput);

    expect(req.scheme).toBe(I402_SCHEMES.UPI);
    expect(req.network).toBe(I402_NETWORKS.UPI);
    expect(req.version).toBe(I402_VERSION);
    expect(req.currency).toBe("INR");
    expect(req.maxAmountRequired).toBe("50000");
    expect(req.resource).toBe("/api/report");
    expect(req.payTo).toBe("merchant_123");
    expect(req.callback).toBe("https://example.com/callback");
    expect(req.description).toBe("Test report");
    expect(req.provider).toBe("razorpay");
    expect(req.maxTimeoutSeconds).toBe(300);
    expect(req.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it("should build INR scheme requirement", () => {
    const req = buildI402Requirement({ ...validInput, scheme: "inr" });

    expect(req.scheme).toBe(I402_SCHEMES.INR);
    expect(req.network).toBe(I402_NETWORKS.INR);
  });

  it("should accept bigint amount", () => {
    const req = buildI402Requirement({ ...validInput, amountPaise: BigInt(100000) });

    expect(req.maxAmountRequired).toBe("100000");
  });

  it("should clamp timeout to max allowed", () => {
    const req = buildI402Requirement({ ...validInput, maxTimeoutSeconds: 1000 });

    expect(req.maxTimeoutSeconds).toBe(600);
  });

  it("should include metadata with jurisdiction", () => {
    const req = buildI402Requirement({
      ...validInput,
      metadata: { purpose: "api_access", custom: "value" },
    });

    expect(req.metadata?.purpose).toBe("api_access");
    expect(req.metadata?.jurisdiction).toBe("in");
    expect(req.metadata?.custom).toBe("value");
  });

  it("should use provided ID if given", () => {
    const customId = "019234ab-7def-7000-8000-000000000001";
    const req = buildI402Requirement({ ...validInput, id: customId });

    expect(req.id).toBe(customId);
  });

  it("should throw for non-HTTPS callback", () => {
    expect(() =>
      buildI402Requirement({ ...validInput, callback: "http://example.com/callback" })
    ).toThrow(I402ValidationError);
  });

  it("should throw for zero amount", () => {
    expect(() => buildI402Requirement({ ...validInput, amountPaise: 0 })).toThrow(
      I402ValidationError
    );
  });

  it("should throw for negative amount", () => {
    expect(() => buildI402Requirement({ ...validInput, amountPaise: -100 })).toThrow(
      I402ValidationError
    );
  });
});

describe("toHttp402Body", () => {
  const requirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
  });

  it("should create valid 402 body", () => {
    const body = toHttp402Body([requirement]);

    expect(body.x402Version).toBe(1);
    expect(body.error).toBe("Payment required");
    expect(body.accepts).toHaveLength(1);
    expect(body.accepts[0]).toEqual(requirement);
  });

  it("should accept multiple requirements", () => {
    const req2 = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
      scheme: "inr",
    });

    const body = toHttp402Body([requirement, req2]);

    expect(body.accepts).toHaveLength(2);
  });

  it("should throw for empty requirements array", () => {
    expect(() => toHttp402Body([])).toThrow(I402ValidationError);
  });
});

describe("parseI402FromAccepts", () => {
  const requirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
  });

  it("should parse i402 requirements from body", () => {
    const body = toHttp402Body([requirement]);
    const parsed = parseI402FromAccepts(body);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].scheme).toBe(I402_SCHEMES.UPI);
  });

  it("should filter out non-i402 entries", () => {
    const body = {
      x402Version: 1,
      accepts: [
        requirement,
        { scheme: "x402:base", other: "fields" },
        { scheme: "i402:upi", id: "invalid" }, // Invalid - missing fields
      ],
    };

    const parsed = parseI402FromAccepts(body);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].scheme).toBe(I402_SCHEMES.UPI);
  });

  it("should return empty array for invalid body", () => {
    expect(parseI402FromAccepts(null)).toEqual([]);
    expect(parseI402FromAccepts({})).toEqual([]);
    expect(parseI402FromAccepts({ accepts: "not-array" })).toEqual([]);
  });
});

describe("hasI402Options", () => {
  it("should return true when i402 options exist", () => {
    const requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
    });
    const body = toHttp402Body([requirement]);

    expect(hasI402Options(body)).toBe(true);
  });

  it("should return false for empty accepts", () => {
    expect(hasI402Options({ accepts: [] })).toBe(false);
  });

  it("should return false when only non-i402 options exist", () => {
    const body = {
      accepts: [{ scheme: "x402:base" }],
    };

    expect(hasI402Options(body)).toBe(false);
  });
});
