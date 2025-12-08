/**
 * Get current UTC timestamp in ISO 8601 format
 */
export function nowISO(): string {
  return new Date().toISOString();
}

/**
 * Get timestamp for a future time
 */
export function futureISO(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

/**
 * Check if a timestamp is expired
 */
export function isExpired(isoTimestamp: string, now?: Date): boolean {
  const expiry = new Date(isoTimestamp);
  const current = now ?? new Date();
  return expiry.getTime() <= current.getTime();
}

/**
 * Get time bucket for idempotency (floor to bucket size)
 */
export function getTimeBucket(timestamp: number, bucketSizeMs: number): number {
  return Math.floor(timestamp / bucketSizeMs);
}
