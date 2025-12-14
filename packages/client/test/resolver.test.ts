import { describe, it, expect } from "vitest";
import { buildI402Requirement, toHttp402Body, base64urlEncode } from "@i402/core";
import {
  parseI402FromBody,
  parseI402Challenge,
  parseX402ChallengeHeader,
  X402_HEADERS,
  selectRequirement,
  hasI402Options,
  getAvailableProviders,
  getAvailableSchemes,
  formatAmount,
} from "../src/index.js";

describe("resolver", () => {
  const upiRequirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    provider: "razorpay",
    scheme: "upi",
  });

  const inrRequirement = buildI402Requirement({
    amountPaise: 75000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    provider: "cashfree",
    scheme: "inr",
  });

  describe("parseI402FromBody", () => {
    it("should parse i402 requirements from 402 body", () => {
      const body = toHttp402Body([upiRequirement, inrRequirement]);
      const parsed = parseI402FromBody(body);

      expect(parsed).toHaveLength(2);
      expect(parsed[0].scheme).toBe("i402:upi");
      expect(parsed[1].scheme).toBe("i402:inr");
    });

    it("should filter out non-i402 entries", () => {
      const body = {
        x402Version: 1,
        accepts: [
          upiRequirement,
          { scheme: "x402:base", other: "data" },
        ],
      };

      const parsed = parseI402FromBody(body);
      expect(parsed).toHaveLength(1);
    });

    it("should return empty array for invalid body", () => {
      expect(parseI402FromBody(null)).toEqual([]);
      expect(parseI402FromBody({})).toEqual([]);
      expect(parseI402FromBody("invalid")).toEqual([]);
    });
  });

  describe("selectRequirement", () => {
    it("should return first requirement by default", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement]);
      expect(selected?.scheme).toBe("i402:upi");
    });

    it("should prefer specified provider", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement], {
        preferredProvider: "cashfree",
      });
      expect(selected?.provider).toBe("cashfree");
    });

    it("should prefer specified scheme", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement], {
        preferredScheme: "i402:inr",
      });
      expect(selected?.scheme).toBe("i402:inr");
    });

    it("should filter by max amount", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement], {
        maxAmount: 60000,
      });
      expect(selected?.maxAmountRequired).toBe("50000");
    });

    it("should return null if no requirements match max amount", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement], {
        maxAmount: 10000,
      });
      expect(selected).toBeNull();
    });

    it("should filter by allowed providers", () => {
      const selected = selectRequirement([upiRequirement, inrRequirement], {
        allowedProviders: ["cashfree"],
      });
      expect(selected?.provider).toBe("cashfree");
    });

    it("should return null for empty array", () => {
      expect(selectRequirement([])).toBeNull();
    });
  });

  describe("hasI402Options", () => {
    it("should return true when i402 options exist", () => {
      const body = toHttp402Body([upiRequirement]);
      expect(hasI402Options(body)).toBe(true);
    });

    it("should return false for empty accepts", () => {
      expect(hasI402Options({ accepts: [] })).toBe(false);
    });

    it("should return false for invalid body", () => {
      expect(hasI402Options(null)).toBe(false);
    });
  });

  describe("getAvailableProviders", () => {
    it("should return unique providers", () => {
      const req3 = buildI402Requirement({
        amountPaise: 50000,
        resource: "/api/report",
        payTo: "merchant_123",
        callback: "https://example.com/callback",
        provider: "razorpay",
        scheme: "upi",
      });

      const providers = getAvailableProviders([upiRequirement, inrRequirement, req3]);
      expect(providers).toEqual(["razorpay", "cashfree"]);
    });

    it("should handle requirements without providers", () => {
      const noProvider = buildI402Requirement({
        amountPaise: 50000,
        resource: "/api/report",
        payTo: "merchant_123",
        callback: "https://example.com/callback",
      });

      const providers = getAvailableProviders([noProvider]);
      expect(providers).toEqual([]);
    });
  });

  describe("getAvailableSchemes", () => {
    it("should return unique schemes", () => {
      const schemes = getAvailableSchemes([upiRequirement, inrRequirement]);
      expect(schemes).toContain("i402:upi");
      expect(schemes).toContain("i402:inr");
    });
  });

  describe("formatAmount", () => {
    it("should format paise to INR", () => {
      const formatted = formatAmount("50000");
      expect(formatted).toContain("500");
    });

    it("should handle numeric input", () => {
      const formatted = formatAmount(100000);
      expect(formatted).toContain("1,000");
    });
  });

  describe("x402 v2 header interop", () => {
    describe("X402_HEADERS", () => {
      it("should export correct header names", () => {
        expect(X402_HEADERS.PAYMENT_REQUIRED).toBe("payment-required");
        expect(X402_HEADERS.PAYMENT_RESPONSE).toBe("payment-response");
        expect(X402_HEADERS.PAYMENT_SIGNATURE).toBe("payment-signature");
        expect(X402_HEADERS.LEGACY_PROOF).toBe("x-i402-proof");
      });
    });

    describe("parseX402ChallengeHeader", () => {
      it("should parse valid challenge header", () => {
        const payload = {
          x402Version: 2,
          accepts: [upiRequirement, inrRequirement],
        };
        const encoded = base64urlEncode(JSON.stringify(payload));

        const result = parseX402ChallengeHeader(encoded);

        expect(result).not.toBeNull();
        expect(result?.x402Version).toBe(2);
        expect(result?.accepts).toHaveLength(2);
      });

      it("should return null for invalid base64", () => {
        const result = parseX402ChallengeHeader("not-valid-base64!@#");
        expect(result).toBeNull();
      });

      it("should return null for invalid JSON", () => {
        const encoded = base64urlEncode("not json");
        const result = parseX402ChallengeHeader(encoded);
        expect(result).toBeNull();
      });

      it("should return null for missing accepts array", () => {
        const encoded = base64urlEncode(JSON.stringify({ x402Version: 2 }));
        const result = parseX402ChallengeHeader(encoded);
        expect(result).toBeNull();
      });
    });

    describe("parseI402Challenge", () => {
      function createMockResponse(
        status: number,
        body: unknown,
        headers: Record<string, string> = {}
      ): Response {
        const headersObj = new Headers(headers);
        return {
          status,
          headers: headersObj,
          json: async () => body,
        } as Response;
      }

      it("should return empty array for non-402 response", async () => {
        const response = createMockResponse(200, { data: "success" });
        const result = await parseI402Challenge(response);
        expect(result).toEqual([]);
      });

      it("should prefer header-based challenge over body", async () => {
        // Create a header with different requirements than body
        const headerPayload = {
          x402Version: 2,
          accepts: [upiRequirement],
        };
        const encodedHeader = base64urlEncode(JSON.stringify(headerPayload));

        const bodyPayload = toHttp402Body([upiRequirement, inrRequirement]);

        const response = createMockResponse(402, bodyPayload, {
          "payment-required": encodedHeader,
        });

        const result = await parseI402Challenge(response);

        // Should get only one requirement from header (not two from body)
        expect(result).toHaveLength(1);
        expect(result[0].scheme).toBe("i402:upi");
      });

      it("should fallback to body parsing when header absent", async () => {
        const bodyPayload = toHttp402Body([upiRequirement, inrRequirement]);
        const response = createMockResponse(402, bodyPayload);

        const result = await parseI402Challenge(response);

        expect(result).toHaveLength(2);
      });

      it("should fallback to body when header is invalid", async () => {
        const bodyPayload = toHttp402Body([upiRequirement]);
        const response = createMockResponse(402, bodyPayload, {
          "payment-required": "invalid-header-value",
        });

        const result = await parseI402Challenge(response);

        expect(result).toHaveLength(1);
        expect(result[0].scheme).toBe("i402:upi");
      });

      it("should filter to i402 entries only from mixed accepts", async () => {
        const mixedPayload = {
          x402Version: 2,
          accepts: [
            upiRequirement,
            { scheme: "x402:base", network: "base-sepolia", other: "data" },
            inrRequirement,
          ],
        };
        const encodedHeader = base64urlEncode(JSON.stringify(mixedPayload));

        const response = createMockResponse(402, null, {
          "payment-required": encodedHeader,
        });

        const result = await parseI402Challenge(response);

        // Should filter out x402:base, keep only i402:* entries
        expect(result).toHaveLength(2);
        expect(result.every((r) => r.scheme.startsWith("i402:"))).toBe(true);
      });

      it("should return empty array when no i402 options exist", async () => {
        const payload = {
          x402Version: 2,
          accepts: [{ scheme: "x402:base", network: "base-sepolia" }],
        };
        const encodedHeader = base64urlEncode(JSON.stringify(payload));

        const response = createMockResponse(402, null, {
          "payment-required": encodedHeader,
        });

        const result = await parseI402Challenge(response);

        expect(result).toEqual([]);
      });
    });
  });
});
