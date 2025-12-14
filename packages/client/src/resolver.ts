import { parseI402FromAccepts, base64urlDecode, type I402Requirement } from "@i402/core";

/**
 * x402 v2 header names
 */
export const X402_HEADERS = {
  /** x402 v2 challenge header (402 response) */
  PAYMENT_REQUIRED: "payment-required",
  /** x402 v2 proof payload header (retry request) */
  PAYMENT_RESPONSE: "payment-response",
  /** x402 v2 signature header (retry request) */
  PAYMENT_SIGNATURE: "payment-signature",
  /** Legacy i402 v0.1 proof header */
  LEGACY_PROOF: "x-i402-proof",
} as const;

/**
 * x402 v2 challenge payload structure
 */
export interface X402ChallengePayload {
  x402Version: number;
  accepts: unknown[];
}

/**
 * Resolver configuration options
 */
export interface ResolverConfig {
  /** Preferred payment provider */
  preferredProvider?: string;
  /** Preferred payment scheme */
  preferredScheme?: "i402:upi" | "i402:inr";
  /** Maximum amount willing to pay (in paise) */
  maxAmount?: number;
  /** Only accept requirements from these providers */
  allowedProviders?: string[];
}

/**
 * Parse i402 requirements from a fetch Response
 */
export async function parseI402FromResponse(response: Response): Promise<I402Requirement[]> {
  if (response.status !== 402) {
    return [];
  }

  try {
    const body = await response.json();
    return parseI402FromAccepts(body);
  } catch {
    return [];
  }
}

/**
 * Parse i402 requirements from a 402 body object
 */
export function parseI402FromBody(body: unknown): I402Requirement[] {
  return parseI402FromAccepts(body);
}

/**
 * Parse x402 v2 challenge header value
 * @param headerValue - base64url-encoded JSON payload
 * @returns Parsed challenge payload or null if invalid
 */
export function parseX402ChallengeHeader(headerValue: string): X402ChallengePayload | null {
  try {
    const decoded = base64urlDecode(headerValue);
    const jsonString = new TextDecoder().decode(decoded);
    const payload = JSON.parse(jsonString) as X402ChallengePayload;

    // Validate structure
    if (typeof payload !== "object" || payload === null) {
      return null;
    }
    if (!Array.isArray(payload.accepts)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Parse i402 requirements from a 402 Response using x402 v2 headers-first precedence
 *
 * Parsing order:
 * 1. x402 v2 header (Payment-Required) - if present, decode and parse
 * 2. Fallback to JSON body - parse accepts array
 * 3. Filter to i402 entries - keep only scheme.startsWith("i402:")
 *
 * @param response - The 402 Response object
 * @returns Array of i402 requirements (empty if none found or not 402)
 */
export async function parseI402Challenge(response: Response): Promise<I402Requirement[]> {
  if (response.status !== 402) {
    return [];
  }

  // First, try x402 v2 header
  const challengeHeader = response.headers.get(X402_HEADERS.PAYMENT_REQUIRED);
  if (challengeHeader) {
    const payload = parseX402ChallengeHeader(challengeHeader);
    if (payload && Array.isArray(payload.accepts)) {
      const requirements = parseI402FromAccepts(payload);
      if (requirements.length > 0) {
        return requirements;
      }
    }
  }

  // Fallback to body parsing
  try {
    const body = await response.json();
    return parseI402FromAccepts(body);
  } catch {
    return [];
  }
}

/**
 * Select the best requirement from available options
 */
export function selectRequirement(
  requirements: I402Requirement[],
  config: ResolverConfig = {}
): I402Requirement | null {
  if (requirements.length === 0) {
    return null;
  }

  let filtered = [...requirements];

  // Filter by allowed providers
  if (config.allowedProviders && config.allowedProviders.length > 0) {
    filtered = filtered.filter((r) => r.provider && config.allowedProviders!.includes(r.provider));
  }

  // Filter by max amount
  if (config.maxAmount !== undefined) {
    filtered = filtered.filter((r) => Number(r.maxAmountRequired) <= config.maxAmount!);
  }

  if (filtered.length === 0) {
    return null;
  }

  // Prefer specific scheme
  if (config.preferredScheme) {
    const schemeMatch = filtered.find((r) => r.scheme === config.preferredScheme);
    if (schemeMatch) {
      return schemeMatch;
    }
  }

  // Prefer specific provider
  if (config.preferredProvider) {
    const providerMatch = filtered.find((r) => r.provider === config.preferredProvider);
    if (providerMatch) {
      return providerMatch;
    }
  }

  // Default: prefer UPI, then sort by amount (lowest first)
  filtered.sort((a, b) => {
    // UPI first
    if (a.scheme === "i402:upi" && b.scheme !== "i402:upi") return -1;
    if (b.scheme === "i402:upi" && a.scheme !== "i402:upi") return 1;

    // Then by amount
    return Number(a.maxAmountRequired) - Number(b.maxAmountRequired);
  });

  return filtered[0];
}

/**
 * Check if a response is a 402 requiring payment
 */
export function isPaymentRequired(response: Response): boolean {
  return response.status === 402;
}

/**
 * Check if a body contains i402 options
 */
export function hasI402Options(body: unknown): boolean {
  return parseI402FromAccepts(body).length > 0;
}

/**
 * Get all unique providers from requirements
 */
export function getAvailableProviders(requirements: I402Requirement[]): string[] {
  const providers = requirements.map((r) => r.provider).filter((p): p is string => p !== undefined);
  return [...new Set(providers)];
}

/**
 * Get all unique schemes from requirements
 */
export function getAvailableSchemes(requirements: I402Requirement[]): string[] {
  return [...new Set(requirements.map((r) => r.scheme))];
}

/**
 * Format amount in paise to human-readable INR string
 */
export function formatAmount(paise: string | number): string {
  const amount = Number(paise) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(amount);
}
