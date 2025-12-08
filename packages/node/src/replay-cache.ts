/**
 * Interface for replay prevention cache
 *
 * Implementations should store idempotency keys with TTL
 * to prevent duplicate payment processing.
 */
export interface ReplayCache {
  /**
   * Check if a key exists in the cache
   */
  has(key: string): Promise<boolean>;

  /**
   * Set a key with a value and TTL
   */
  set(key: string, value: unknown, ttlMs: number): Promise<void>;

  /**
   * Get a value from the cache
   */
  get(key: string): Promise<unknown | null>;

  /**
   * Delete a key from the cache
   */
  delete(key: string): Promise<boolean>;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

/**
 * Create an in-memory replay cache
 *
 * Suitable for single-instance deployments.
 * For multi-instance deployments, use a distributed cache like Redis.
 */
export function createInMemoryReplayCache(): ReplayCache {
  const cache = new Map<string, CacheEntry>();

  // Periodic cleanup of expired entries
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) {
        cache.delete(key);
      }
    }
  }, 60000); // Clean up every minute

  // Allow the interval to not prevent process exit
  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return {
    async has(key: string): Promise<boolean> {
      const entry = cache.get(key);
      if (!entry) {
        return false;
      }
      if (entry.expiresAt <= Date.now()) {
        cache.delete(key);
        return false;
      }
      return true;
    },

    async set(key: string, value: unknown, ttlMs: number): Promise<void> {
      cache.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
      });
    },

    async get(key: string): Promise<unknown | null> {
      const entry = cache.get(key);
      if (!entry) {
        return null;
      }
      if (entry.expiresAt <= Date.now()) {
        cache.delete(key);
        return null;
      }
      return entry.value;
    },

    async delete(key: string): Promise<boolean> {
      return cache.delete(key);
    },
  };
}

/**
 * Create a no-op cache for testing or when replay protection is not needed
 */
export function createNoOpReplayCache(): ReplayCache {
  return {
    async has(_key: string): Promise<boolean> {
      return false;
    },
    async set(_key: string, _value: unknown, _ttlMs: number): Promise<void> {
      // No-op
    },
    async get(_key: string): Promise<unknown | null> {
      return null;
    },
    async delete(_key: string): Promise<boolean> {
      return false;
    },
  };
}
