import { describe, it, expect } from "vitest";
import { buildI402Requirement } from "@i402/core";
import {
  buildUPIIntent,
  buildUPIIntentFromRequirement,
  determinePaymentAction,
  isValidUPIIntent,
  parseUPIIntent,
} from "../src/index.js";

describe("intent", () => {
  describe("buildUPIIntent", () => {
    it("should build a valid UPI intent URI", () => {
      const intent = buildUPIIntent({
        pa: "merchant@upi",
        pn: "Test Merchant",
        am: "500.00",
        cu: "INR",
        tn: "Test payment",
      });

      expect(intent.startsWith("upi://pay?")).toBe(true);
      expect(intent).toContain("pa=merchant%40upi");
      expect(intent).toContain("pn=Test+Merchant");
      expect(intent).toContain("am=500.00");
      expect(intent).toContain("cu=INR");
    });

    it("should only include provided parameters", () => {
      const intent = buildUPIIntent({
        pa: "merchant@upi",
      });

      expect(intent).toBe("upi://pay?pa=merchant%40upi");
    });
  });

  describe("buildUPIIntentFromRequirement", () => {
    it("should build intent from requirement", () => {
      const requirement = buildI402Requirement({
        amountPaise: 50000,
        resource: "/api/report",
        payTo: "merchant_123",
        callback: "https://example.com/callback",
        description: "Analytics report",
      });

      const intent = buildUPIIntentFromRequirement(
        requirement,
        "merchant@upi",
        "Test Merchant"
      );

      expect(intent.startsWith("upi://pay?")).toBe(true);
      expect(intent).toContain("pa=merchant%40upi");
      expect(intent).toContain("pn=Test+Merchant");
      expect(intent).toContain("am=500.00");
      expect(intent).toContain("tn=Analytics+report");
    });
  });

  describe("determinePaymentAction", () => {
    const requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
    });

    it("should return redirect action when URL provided", () => {
      const action = determinePaymentAction(requirement, {
        redirectUrl: "https://pay.example.com/checkout",
      });

      expect(action.type).toBe("redirect");
      expect(action.url).toBe("https://pay.example.com/checkout");
    });

    it("should return intent action when intentUri provided", () => {
      const action = determinePaymentAction(requirement, {
        intentUri: "upi://pay?pa=test@upi&am=500",
      });

      expect(action.type).toBe("intent");
      expect(action.intentUri).toBe("upi://pay?pa=test@upi&am=500");
    });

    it("should build UPI intent when VPA provided for UPI scheme", () => {
      const action = determinePaymentAction(requirement, {
        vpa: "merchant@upi",
      });

      expect(action.type).toBe("intent");
      expect(action.intentUri).toContain("upi://pay?");
      expect(action.qrData).toBeDefined();
    });

    it("should return manual action as fallback", () => {
      const action = determinePaymentAction(requirement);

      expect(action.type).toBe("manual");
      expect(action.instructions).toBeDefined();
    });
  });

  describe("isValidUPIIntent", () => {
    it("should return true for valid UPI intent", () => {
      expect(isValidUPIIntent("upi://pay?pa=merchant@upi&am=100")).toBe(true);
    });

    it("should return false for non-UPI URI", () => {
      expect(isValidUPIIntent("https://example.com")).toBe(false);
    });

    it("should return false for UPI without pa parameter", () => {
      expect(isValidUPIIntent("upi://pay?am=100")).toBe(false);
    });

    it("should return false for invalid URI", () => {
      expect(isValidUPIIntent("not a uri")).toBe(false);
    });
  });

  describe("parseUPIIntent", () => {
    it("should parse valid UPI intent", () => {
      const params = parseUPIIntent(
        "upi://pay?pa=merchant@upi&pn=Merchant&am=500&cu=INR&tn=Test"
      );

      expect(params).not.toBeNull();
      expect(params?.pa).toBe("merchant@upi");
      expect(params?.pn).toBe("Merchant");
      expect(params?.am).toBe("500");
      expect(params?.cu).toBe("INR");
      expect(params?.tn).toBe("Test");
    });

    it("should return null for non-UPI URI", () => {
      expect(parseUPIIntent("https://example.com")).toBeNull();
    });

    it("should return null for UPI without pa", () => {
      expect(parseUPIIntent("upi://pay?am=100")).toBeNull();
    });

    it("should return null for invalid URI", () => {
      expect(parseUPIIntent("invalid")).toBeNull();
    });
  });
});
