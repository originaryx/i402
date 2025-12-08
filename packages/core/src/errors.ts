import type { I402Problem, I402Requirement, I402ErrorType } from "./types.js";
import { I402_ERROR_TYPES } from "./constants.js";

/**
 * Base error class for i402 errors
 */
export class I402Error extends Error {
  readonly problem: I402Problem;

  constructor(problem: I402Problem) {
    super(problem.detail);
    this.name = "I402Error";
    this.problem = problem;
  }

  /**
   * Get the HTTP status code for this error
   */
  get status(): number {
    return this.problem.status;
  }

  /**
   * Convert to JSON for HTTP response
   */
  toJSON(): I402Problem {
    return this.problem;
  }
}

/**
 * Format amount in paise to INR for display
 */
function formatAmount(paise: string): string {
  const amount = Number(paise) / 100;
  return `₹${amount.toFixed(2)}`;
}

/**
 * Create a "Payment Required" problem for 402 responses
 */
export function paymentRequiredProblem(
  requirements: I402Requirement[],
  detail?: string
): I402Problem {
  const first = requirements[0];
  const providers = [...new Set(requirements.map((r) => r.provider).filter(Boolean))] as string[];

  return {
    type: I402_ERROR_TYPES.PAYMENT_REQUIRED,
    title: "Payment Required",
    status: 402,
    detail:
      detail ??
      `Access to ${first?.resource ?? "this resource"} requires payment of ${formatAmount(first?.maxAmountRequired ?? "0")}`,
    instance: first?.resource,
    "required-amount": first?.maxAmountRequired,
    "accepted-providers": providers.length > 0 ? providers : undefined,
  };
}

/**
 * Create an "Invalid Proof" problem
 */
export function invalidProofProblem(detail: string, instance?: string): I402Problem {
  return {
    type: I402_ERROR_TYPES.INVALID_PROOF,
    title: "Invalid Payment Proof",
    status: 403,
    detail,
    ...(instance && { instance }),
  };
}

/**
 * Create an "Expired Proof" problem
 */
export function expiredProofProblem(detail: string, instance?: string): I402Problem {
  return {
    type: I402_ERROR_TYPES.EXPIRED_PROOF,
    title: "Expired Payment Proof",
    status: 403,
    detail,
    ...(instance && { instance }),
  };
}

/**
 * Create an "Expired Requirement" problem
 */
export function expiredRequirementProblem(detail: string, instance?: string): I402Problem {
  return {
    type: I402_ERROR_TYPES.EXPIRED_REQUIREMENT,
    title: "Requirement Expired",
    status: 410,
    detail,
    ...(instance && { instance }),
  };
}

/**
 * Create an "Invalid Requirement" problem
 */
export function invalidRequirementProblem(detail: string, instance?: string): I402Problem {
  return {
    type: I402_ERROR_TYPES.INVALID_REQUIREMENT,
    title: "Invalid Requirement",
    status: 400,
    detail,
    ...(instance && { instance }),
  };
}

/**
 * Create a "Replay Detected" problem
 */
export function replayDetectedProblem(idempotencyKey: string): I402Problem {
  return {
    type: I402_ERROR_TYPES.REPLAY_DETECTED,
    title: "Replay Detected",
    status: 409,
    detail: `Idempotency key ${idempotencyKey} was already used with different parameters`,
  };
}

/**
 * Create a "Provider Error" problem
 */
export function providerErrorProblem(
  provider: string,
  detail: string,
  instance?: string
): I402Problem {
  return {
    type: I402_ERROR_TYPES.PROVIDER_ERROR,
    title: "Provider Error",
    status: 502,
    detail: `Error from payment provider ${provider}: ${detail}`,
    ...(instance && { instance }),
  };
}

/**
 * Create a generic problem object
 */
export function createProblem(
  type: I402ErrorType | `https://i402.org/errors/${string}`,
  title: string,
  status: I402Problem["status"],
  detail: string,
  extras?: Omit<I402Problem, "type" | "title" | "status" | "detail">
): I402Problem {
  return {
    type,
    title,
    status,
    detail,
    ...extras,
  };
}

/**
 * Check if a value is an I402Problem
 */
export function isI402Problem(value: unknown): value is I402Problem {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.type === "string" &&
    v.type.startsWith("https://i402.org/errors/") &&
    typeof v.title === "string" &&
    typeof v.status === "number" &&
    typeof v.detail === "string"
  );
}
