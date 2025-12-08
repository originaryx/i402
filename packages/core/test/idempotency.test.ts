import { describe, it, expect } from "vitest";
import { generateIdempotencyKey, simpleIdempotencyKey } from "../src/index.js";

describe("idempotency", () => {
  describe("generateIdempotencyKey", () => {
    const baseInput = {
      requirementId: "019234ab-7def-7000-8000-000000000001",
      payTo: "merchant_123",
      amount: "50000",
    };

    it("should generate a stable key for same inputs", async () => {
      const timestamp = Date.now();

      const key1 = await generateIdempotencyKey({ ...baseInput, timestamp });
      const key2 = await generateIdempotencyKey({ ...baseInput, timestamp });

      expect(key1).toBe(key2);
    });

    it("should start with i402_ prefix", async () => {
      const key = await generateIdempotencyKey(baseInput);
      expect(key.startsWith("i402_")).toBe(true);
    });

    it("should produce different keys for different amounts", async () => {
      const timestamp = Date.now();

      const key1 = await generateIdempotencyKey({ ...baseInput, amount: "50000", timestamp });
      const key2 = await generateIdempotencyKey({ ...baseInput, amount: "60000", timestamp });

      expect(key1).not.toBe(key2);
    });

    it("should produce different keys for different requirements", async () => {
      const timestamp = Date.now();

      const key1 = await generateIdempotencyKey({
        ...baseInput,
        requirementId: "019234ab-7def-7000-8000-000000000001",
        timestamp,
      });
      const key2 = await generateIdempotencyKey({
        ...baseInput,
        requirementId: "019234ab-7def-7000-8000-000000000002",
        timestamp,
      });

      expect(key1).not.toBe(key2);
    });

    it("should produce same key within time bucket", async () => {
      const bucketSizeMs = 3600000; // 1 hour
      const baseTime = Date.now();
      const withinBucket = baseTime + 1000; // 1 second later

      const key1 = await generateIdempotencyKey({
        ...baseInput,
        timestamp: baseTime,
        bucketSizeMs,
      });
      const key2 = await generateIdempotencyKey({
        ...baseInput,
        timestamp: withinBucket,
        bucketSizeMs,
      });

      expect(key1).toBe(key2);
    });

    it("should produce different keys across time buckets", async () => {
      const bucketSizeMs = 3600000; // 1 hour
      const baseTime = Date.now();
      const nextBucket = baseTime + bucketSizeMs + 1;

      const key1 = await generateIdempotencyKey({
        ...baseInput,
        timestamp: baseTime,
        bucketSizeMs,
      });
      const key2 = await generateIdempotencyKey({
        ...baseInput,
        timestamp: nextBucket,
        bucketSizeMs,
      });

      expect(key1).not.toBe(key2);
    });

    it("should include agentId when provided", async () => {
      const timestamp = Date.now();

      const keyWithoutAgent = await generateIdempotencyKey({
        ...baseInput,
        timestamp,
      });
      const keyWithAgent = await generateIdempotencyKey({
        ...baseInput,
        timestamp,
        agentId: "agent-123",
      });

      expect(keyWithoutAgent).not.toBe(keyWithAgent);
    });
  });

  describe("simpleIdempotencyKey", () => {
    it("should generate a key with i402_ prefix", () => {
      const key = simpleIdempotencyKey("req-123", "50000");
      expect(key.startsWith("i402_")).toBe(true);
    });

    it("should include requirement ID prefix", () => {
      const key = simpleIdempotencyKey("019234ab-7def-7000-8000-000000000001", "50000");
      expect(key).toContain("019234ab");
    });

    it("should include amount", () => {
      const key = simpleIdempotencyKey("req-123", "50000");
      expect(key).toContain("50000");
    });

    it("should be different for different amounts", () => {
      const key1 = simpleIdempotencyKey("req-123", "50000");
      const key2 = simpleIdempotencyKey("req-123", "60000");
      expect(key1).not.toBe(key2);
    });
  });
});
