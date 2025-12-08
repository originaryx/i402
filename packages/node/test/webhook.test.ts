import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildI402Requirement,
  generateKeyPair,
  type I402KeyPair,
  type I402Requirement,
  type I402Receipt,
} from "@i402/core";
import {
  createWebhookHandler,
  createMockProvider,
  createMockWebhookPayload,
  createProviderRegistry,
  createInMemoryReplayCache,
  type WebhookStorage,
  type KeyPairProvider,
  type WebhookContext,
} from "../src/index.js";

describe("createWebhookHandler", () => {
  let keyPair: I402KeyPair;
  let requirement: I402Requirement;
  let storage: WebhookStorage;
  let keyPairProvider: KeyPairProvider;

  beforeEach(async () => {
    keyPair = await generateKeyPair("test-key");

    requirement = buildI402Requirement({
      amountPaise: 50000,
      resource: "/api/report",
      payTo: "merchant_123",
      callback: "https://example.com/callback",
    });

    // Mock storage
    const requirements = new Map<string, I402Requirement>();
    const receipts = new Map<string, I402Receipt>();
    requirements.set(requirement.id, requirement);

    storage = {
      findRequirement: vi.fn(async (id: string) => requirements.get(id) ?? null),
      saveReceipt: vi.fn(async (receipt: I402Receipt) => {
        receipts.set(receipt.id, receipt);
      }),
      markRequirementFulfilled: vi.fn(),
    };

    keyPairProvider = {
      getKeyPair: async () => keyPair,
      getIssuer: () => "test.example.com",
    };
  });

  it("should process valid webhook and generate receipt", async () => {
    const registry = createProviderRegistry();
    registry.register(createMockProvider());

    const handler = createWebhookHandler({
      providers: registry,
      storage,
      keyPairProvider,
    });

    const { body, headers } = createMockWebhookPayload(requirement.id, {
      amount: "50000",
      status: "captured",
      orderId: requirement.id,
    });

    const ctx: WebhookContext = {
      rawBody: body,
      headers,
      path: "/webhook/mock",
    };

    const result = await handler(ctx);

    expect(result.success).toBe(true);
    expect(result.receipt).toBeDefined();
    expect(result.receipt?.requirement.id).toBe(requirement.id);
    expect(result.proof?.status).toBe("captured");

    expect(storage.findRequirement).toHaveBeenCalledWith(requirement.id);
    expect(storage.saveReceipt).toHaveBeenCalled();
  });

  it("should detect replay attacks", async () => {
    const registry = createProviderRegistry();
    registry.register(createMockProvider());
    const replayCache = createInMemoryReplayCache();

    const handler = createWebhookHandler({
      providers: registry,
      storage,
      keyPairProvider,
      replayCache,
    });

    const { body, headers } = createMockWebhookPayload(requirement.id, {
      amount: "50000",
      status: "captured",
      orderId: requirement.id,
      idempotencyKey: "same_key_123",
    });

    const ctx: WebhookContext = {
      rawBody: body,
      headers,
      path: "/webhook/mock",
    };

    // First call succeeds
    const result1 = await handler(ctx);
    expect(result1.success).toBe(true);

    // Second call with same idempotency key fails
    const result2 = await handler(ctx);
    expect(result2.success).toBe(false);
    expect(result2.error).toContain("Replay");
  });

  it("should return error when requirement not found", async () => {
    const registry = createProviderRegistry();
    registry.register(createMockProvider());

    const handler = createWebhookHandler({
      providers: registry,
      storage,
      keyPairProvider,
    });

    const { body, headers } = createMockWebhookPayload("unknown-req-id", {
      orderId: "unknown-req-id",
    });

    const ctx: WebhookContext = {
      rawBody: body,
      headers,
      path: "/webhook/mock",
    };

    const result = await handler(ctx);

    expect(result.success).toBe(false);
    expect(result.error).toContain("not found");
  });

  it("should skip receipt for failed payments", async () => {
    const registry = createProviderRegistry();
    registry.register(createMockProvider());

    const handler = createWebhookHandler({
      providers: registry,
      storage,
      keyPairProvider,
    });

    const { body, headers } = createMockWebhookPayload(requirement.id, {
      status: "failed",
      orderId: requirement.id,
    });

    const ctx: WebhookContext = {
      rawBody: body,
      headers,
      path: "/webhook/mock",
    };

    const result = await handler(ctx);

    expect(result.success).toBe(true);
    expect(result.receipt).toBeUndefined();
    expect(result.proof?.status).toBe("failed");
    expect(storage.saveReceipt).not.toHaveBeenCalled();
  });

  it("should return error when no provider can parse webhook", async () => {
    const registry = createProviderRegistry();
    // Register provider that rejects webhooks
    registry.register(createMockProvider({ webhookValid: false }));

    const handler = createWebhookHandler({
      providers: registry,
      storage,
      keyPairProvider,
    });

    const ctx: WebhookContext = {
      rawBody: JSON.stringify({ unknown: "format" }),
      headers: {},
      path: "/webhook/unknown",
    };

    const result = await handler(ctx);

    expect(result.success).toBe(false);
    expect(result.error).toContain("No provider");
  });
});
