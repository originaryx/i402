import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createInMemoryReplayCache, createNoOpReplayCache } from "../src/index.js";

describe("createInMemoryReplayCache", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should store and retrieve values", async () => {
    const cache = createInMemoryReplayCache();

    await cache.set("key1", { data: "test" }, 60000);

    expect(await cache.has("key1")).toBe(true);
    expect(await cache.get("key1")).toEqual({ data: "test" });
  });

  it("should return false for non-existent keys", async () => {
    const cache = createInMemoryReplayCache();

    expect(await cache.has("nonexistent")).toBe(false);
    expect(await cache.get("nonexistent")).toBeNull();
  });

  it("should expire entries after TTL", async () => {
    const cache = createInMemoryReplayCache();

    await cache.set("expiring", "value", 1000);

    expect(await cache.has("expiring")).toBe(true);

    vi.advanceTimersByTime(1001);

    expect(await cache.has("expiring")).toBe(false);
    expect(await cache.get("expiring")).toBeNull();
  });

  it("should delete entries", async () => {
    const cache = createInMemoryReplayCache();

    await cache.set("toDelete", "value", 60000);
    expect(await cache.has("toDelete")).toBe(true);

    const deleted = await cache.delete("toDelete");
    expect(deleted).toBe(true);
    expect(await cache.has("toDelete")).toBe(false);
  });

  it("should return false when deleting non-existent key", async () => {
    const cache = createInMemoryReplayCache();

    const deleted = await cache.delete("nonexistent");
    expect(deleted).toBe(false);
  });

  it("should handle multiple keys", async () => {
    const cache = createInMemoryReplayCache();

    await cache.set("key1", "value1", 60000);
    await cache.set("key2", "value2", 60000);
    await cache.set("key3", "value3", 60000);

    expect(await cache.has("key1")).toBe(true);
    expect(await cache.has("key2")).toBe(true);
    expect(await cache.has("key3")).toBe(true);
    expect(await cache.get("key1")).toBe("value1");
    expect(await cache.get("key2")).toBe("value2");
    expect(await cache.get("key3")).toBe("value3");
  });
});

describe("createNoOpReplayCache", () => {
  it("should always return false for has", async () => {
    const cache = createNoOpReplayCache();

    await cache.set("key", "value", 60000);
    expect(await cache.has("key")).toBe(false);
  });

  it("should always return null for get", async () => {
    const cache = createNoOpReplayCache();

    await cache.set("key", "value", 60000);
    expect(await cache.get("key")).toBeNull();
  });

  it("should always return false for delete", async () => {
    const cache = createNoOpReplayCache();

    expect(await cache.delete("key")).toBe(false);
  });
});
