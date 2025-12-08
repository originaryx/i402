import type { I402Requirement, I402Http402Body, I402Scheme, I402Network } from "./types.js";
import {
  I402_VERSION,
  I402_SCHEMES,
  I402_NETWORKS,
  I402_DEFAULTS,
  SCHEME_NETWORK_MAP,
} from "./constants.js";
import { generateUUIDv7 } from "./utils/uuid.js";
import { isValidI402Requirement } from "./validation.js";
import { I402ValidationError } from "./validation.js";

/**
 * Input options for building a requirement
 */
export interface BuildRequirementInput {
  /** Payment scheme (defaults to 'upi') */
  scheme?: "upi" | "inr" | "ercdc";
  /** Amount in paise (smallest currency unit) */
  amountPaise: number | bigint;
  /** Resource path being paid for */
  resource: string;
  /** Merchant identifier */
  payTo: string;
  /** Callback URL for webhooks */
  callback: string;
  /** Human-readable description */
  description?: string;
  /** Preferred payment provider */
  provider?: string;
  /** Maximum timeout in seconds */
  maxTimeoutSeconds?: number;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Custom ID (defaults to generated UUIDv7) */
  id?: string;
}

/**
 * Build an I402Requirement from input options
 */
export function buildI402Requirement(input: BuildRequirementInput): I402Requirement {
  const schemeKey = (input.scheme ?? "upi").toUpperCase() as keyof typeof I402_SCHEMES;
  const scheme = I402_SCHEMES[schemeKey];
  const network = I402_NETWORKS[schemeKey];

  if (!scheme || !network) {
    throw new I402ValidationError(`Invalid scheme: ${input.scheme}`, input.scheme, "scheme");
  }

  // Validate amount
  const amount = BigInt(input.amountPaise);
  if (amount <= 0n) {
    throw new I402ValidationError("Amount must be positive", input.amountPaise, "amountPaise");
  }

  // Validate callback URL
  try {
    const url = new URL(input.callback);
    if (url.protocol !== "https:") {
      throw new I402ValidationError("Callback URL must use HTTPS", input.callback, "callback");
    }
  } catch (e) {
    if (e instanceof I402ValidationError) throw e;
    throw new I402ValidationError("Invalid callback URL", input.callback, "callback");
  }

  // Clamp timeout
  const timeout = Math.min(
    Math.max(input.maxTimeoutSeconds ?? I402_DEFAULTS.MAX_TIMEOUT_SECONDS, 1),
    I402_DEFAULTS.MAX_ALLOWED_TIMEOUT
  );

  const requirement: I402Requirement = {
    scheme,
    network,
    id: input.id ?? generateUUIDv7(),
    version: I402_VERSION,
    currency: "INR",
    maxAmountRequired: amount.toString(),
    resource: input.resource,
    payTo: input.payTo,
    callback: input.callback,
    maxTimeoutSeconds: timeout,
    ...(input.description && { description: input.description }),
    ...(input.provider && { provider: input.provider }),
    ...(input.metadata && {
      metadata: {
        ...input.metadata,
        jurisdiction: "in" as const,
      },
    }),
  };

  // Validate the built requirement
  if (!isValidI402Requirement(requirement)) {
    throw new I402ValidationError("Built requirement is invalid", requirement);
  }

  return requirement;
}

/**
 * Convert requirements to an HTTP 402 response body
 */
export function toHttp402Body(requirements: I402Requirement[]): I402Http402Body {
  if (requirements.length === 0) {
    throw new I402ValidationError("At least one requirement is required", requirements);
  }

  return {
    x402Version: 1,
    accepts: requirements,
    error: "Payment required",
  };
}

/**
 * Parse i402 requirements from an accepts array or 402 body
 */
export function parseI402FromAccepts(body: unknown): I402Requirement[] {
  if (typeof body !== "object" || body === null) {
    return [];
  }

  const accepts = (body as Record<string, unknown>).accepts;
  if (!Array.isArray(accepts)) {
    return [];
  }

  return accepts.filter((entry): entry is I402Requirement => {
    if (typeof entry !== "object" || entry === null) {
      return false;
    }
    const scheme = (entry as Record<string, unknown>).scheme;
    return (
      typeof scheme === "string" &&
      scheme.startsWith("i402:") &&
      isValidI402Requirement(entry)
    );
  });
}

/**
 * Check if a 402 body contains i402 options
 */
export function hasI402Options(body: unknown): boolean {
  return parseI402FromAccepts(body).length > 0;
}

/**
 * Get the network for a given scheme
 */
export function getNetworkForScheme(scheme: I402Scheme): I402Network {
  return SCHEME_NETWORK_MAP[scheme];
}

/**
 * Validate scheme and network consistency
 */
export function isValidSchemeNetworkPair(scheme: I402Scheme, network: I402Network): boolean {
  return SCHEME_NETWORK_MAP[scheme] === network;
}
