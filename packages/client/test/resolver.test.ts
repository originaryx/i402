import { describe, it, expect } from "vitest";
import { buildI402Requirement, toHttp402Body } from "@i402/core";
import {
  parseI402FromBody,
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
});
