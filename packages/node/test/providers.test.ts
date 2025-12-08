import { describe, it, expect, beforeEach } from "vitest";
import { buildI402Requirement, generateKeyPair } from "@i402/core";
import {
  createMockProvider,
  createMockWebhookPayload,
  createProviderRegistry,
  type WebhookContext,
} from "../src/index.js";

describe("createMockProvider", () => {
  const requirement = buildI402Requirement({
    amountPaise: 50000,
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://example.com/callback",
    provider: "mock",
  });

  it("should have correct name", () => {
    const provider = createMockProvider();
    expect(provider.name).toBe("mock");
  });

  describe("createPayment", () => {
    it("should create a payment successfully", async () => {
      const provider = createMockProvider();

      const result = await provider.createPayment({
        requirement,
        idempotencyKey: "test_key_123",
      });

      expect(result.orderId).toMatch(/^mock_order_/);
      expect(result.redirectUrl).toMatch(/^https:\/\/mock\.i402\.dev\/pay\//);
      expect(result.intentUri).toMatch(/^upi:\/\/pay\?/);
      expect(result.expiresAt).toBeDefined();
    });

    it("should simulate delay when configured", async () => {
      const provider = createMockProvider({ simulatedDelayMs: 50 });

      const start = Date.now();
      await provider.createPayment({
        requirement,
        idempotencyKey: "test_key_123",
      });
      const elapsed = Date.now() - start;

      expect(elapsed).toBeGreaterThanOrEqual(45);
    });
  });

  describe("parseWebhook", () => {
    it("should parse valid webhook payload", async () => {
      const provider = createMockProvider();
      const { body, headers } = createMockWebhookPayload(requirement.id, {
        amount: "50000",
        status: "captured",
      });

      const ctx: WebhookContext = {
        rawBody: body,
        headers,
        path: "/webhook/mock",
      };

      const result = await provider.parseWebhook(ctx);

      expect(result).not.toBeNull();
      expect(result!.proof.requirementId).toBe(requirement.id);
      expect(result!.proof.status).toBe("captured");
      expect(result!.proof.amountPaid).toBe("50000");
      expect(result!.proof.provider).toBe("mock");
    });

    it("should return null for invalid webhook", async () => {
      const provider = createMockProvider();

      const ctx: WebhookContext = {
        rawBody: "invalid json",
        headers: {},
        path: "/webhook/mock",
      };

      const result = await provider.parseWebhook(ctx);
      expect(result).toBeNull();
    });

    it("should return null when webhook validation fails", async () => {
      const provider = createMockProvider({ webhookValid: false });
      const { body, headers } = createMockWebhookPayload(requirement.id);

      const ctx: WebhookContext = {
        rawBody: body,
        headers,
        path: "/webhook/mock",
      };

      const result = await provider.parseWebhook(ctx);
      expect(result).toBeNull();
    });
  });

  describe("verifyWebhookSignature", () => {
    it("should return true by default", () => {
      const provider = createMockProvider();

      const isValid = provider.verifyWebhookSignature({
        rawBody: "{}",
        headers: {},
        path: "/webhook",
      });

      expect(isValid).toBe(true);
    });

    it("should return false when configured", () => {
      const provider = createMockProvider({ webhookValid: false });

      const isValid = provider.verifyWebhookSignature({
        rawBody: "{}",
        headers: {},
        path: "/webhook",
      });

      expect(isValid).toBe(false);
    });
  });
});

describe("createProviderRegistry", () => {
  it("should register and retrieve providers", () => {
    const registry = createProviderRegistry();
    const mockProvider = createMockProvider();

    registry.register(mockProvider);

    expect(registry.has("mock")).toBe(true);
    expect(registry.get("mock")).toBe(mockProvider);
    expect(registry.list()).toContain("mock");
  });

  it("should return undefined for unknown provider", () => {
    const registry = createProviderRegistry();
    expect(registry.get("unknown")).toBeUndefined();
    expect(registry.has("unknown")).toBe(false);
  });

  it("should list all registered providers", () => {
    const registry = createProviderRegistry();
    const mock1 = createMockProvider();

    registry.register(mock1);

    const list = registry.list();
    expect(list).toEqual(["mock"]);
  });
});

describe("createMockWebhookPayload", () => {
  it("should create valid payload with defaults", () => {
    const { body, headers } = createMockWebhookPayload("req-123");

    const parsed = JSON.parse(body);
    expect(parsed.event).toBe("payment.captured");
    expect(parsed.payment.requirementId).toBe("req-123");
    expect(parsed.payment.status).toBe("captured");
    expect(headers["content-type"]).toBe("application/json");
  });

  it("should use custom options", () => {
    const { body } = createMockWebhookPayload("req-456", {
      status: "failed",
      amount: "99900",
      orderId: "custom_order",
    });

    const parsed = JSON.parse(body);
    expect(parsed.event).toBe("payment.failed");
    expect(parsed.payment.status).toBe("failed");
    expect(parsed.payment.amountPaid).toBe("99900");
    expect(parsed.payment.orderId).toBe("custom_order");
  });
});
