/**
 * Generate a UUIDv7 according to RFC 9562
 *
 * Structure:
 * - 48 bits: Unix timestamp in milliseconds
 * - 4 bits: Version (7)
 * - 12 bits: Random
 * - 2 bits: Variant
 * - 62 bits: Random
 */
export function generateUUIDv7(): string {
  const timestamp = Date.now();

  // Convert timestamp to 6 bytes (48 bits)
  const timestampBytes = new Uint8Array(6);
  let ts = timestamp;
  for (let i = 5; i >= 0; i--) {
    timestampBytes[i] = ts & 0xff;
    ts = Math.floor(ts / 256);
  }

  // Generate random bytes
  const randomBytes = new Uint8Array(10);
  crypto.getRandomValues(randomBytes);

  // Build the UUID bytes
  const uuid = new Uint8Array(16);

  // First 6 bytes: timestamp
  uuid.set(timestampBytes, 0);

  // Next 2 bytes: version (7) + random
  uuid[6] = (0x70 | (randomBytes[0] & 0x0f)); // version 7
  uuid[7] = randomBytes[1];

  // Next 2 bytes: variant + random
  uuid[8] = (0x80 | (randomBytes[2] & 0x3f)); // variant RFC 4122
  uuid[9] = randomBytes[3];

  // Last 6 bytes: random
  uuid[10] = randomBytes[4];
  uuid[11] = randomBytes[5];
  uuid[12] = randomBytes[6];
  uuid[13] = randomBytes[7];
  uuid[14] = randomBytes[8];
  uuid[15] = randomBytes[9];

  // Convert to string format
  const hex = Array.from(uuid)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Validate that a string is a valid UUIDv7
 */
export function isValidUUIDv7(value: string): boolean {
  // UUIDv7 format: xxxxxxxx-xxxx-7xxx-yxxx-xxxxxxxxxxxx
  // where y is 8, 9, a, or b (variant bits)
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Extract timestamp from a UUIDv7
 */
export function extractTimestampFromUUIDv7(uuid: string): number | null {
  if (!isValidUUIDv7(uuid)) {
    return null;
  }

  // Remove dashes and get first 12 hex chars (48 bits = 6 bytes)
  const hex = uuid.replace(/-/g, "").slice(0, 12);
  return parseInt(hex, 16);
}
