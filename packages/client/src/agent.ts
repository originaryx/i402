import type { I402Requirement, I402PaymentProof } from "@i402/core";
import { base64urlEncode } from "@i402/core";
import {
  parseI402FromResponse,
  selectRequirement,
  formatAmount,
  type ResolverConfig,
} from "./resolver.js";
import { determinePaymentAction, type PaymentAction } from "./intent.js";

/**
 * Agent payment handler - called when payment is needed
 */
export interface PaymentHandler {
  /**
   * Handle a payment requirement
   * Should prompt the user and return the proof when payment is complete
   */
  handlePayment(action: PaymentAction): Promise<I402PaymentProof | null>;
}

/**
 * Console-based payment handler for CLI agents
 */
export const consolePaymentHandler: PaymentHandler = {
  async handlePayment(action: PaymentAction): Promise<I402PaymentProof | null> {
    const { requirement } = action;

    console.log("\n--- Payment Required ---");
    console.log(`Resource: ${requirement.resource}`);
    console.log(`Amount: ${formatAmount(requirement.maxAmountRequired)}`);
    console.log(`Provider: ${requirement.provider ?? "any"}`);

    if (action.type === "redirect" && action.url) {
      console.log(`\nPlease visit: ${action.url}`);
    } else if (action.type === "intent" && action.intentUri) {
      console.log(`\nUPI Intent: ${action.intentUri}`);
    } else if (action.instructions) {
      console.log(`\n${action.instructions}`);
    }

    console.log("\nWaiting for payment confirmation...");
    console.log("(In a real implementation, this would wait for webhook callback)");

    // In a real implementation, this would:
    // 1. Poll for payment status
    // 2. Wait for webhook notification
    // 3. Return the proof once available
    return null;
  },
};

/**
 * Agent request options
 */
export interface AgentRequestOptions extends RequestInit {
  /** Resolver configuration */
  resolverConfig?: ResolverConfig;
  /** Payment handler */
  paymentHandler?: PaymentHandler;
  /** Maximum payment retries */
  maxPaymentRetries?: number;
  /** Provider payment output (from createPayment) */
  providerOutput?: {
    redirectUrl?: string;
    intentUri?: string;
  };
}

/**
 * Agent request result
 */
export interface AgentRequestResult {
  /** The final response */
  response: Response;
  /** Whether payment was required */
  paymentRequired: boolean;
  /** The payment proof used (if any) */
  proof?: I402PaymentProof;
  /** The requirement that was paid (if any) */
  requirement?: I402Requirement;
  /** All available requirements */
  requirements?: I402Requirement[];
}

/**
 * Encode a proof for the X-I402-PROOF header
 */
export function encodeProofHeader(proof: I402PaymentProof): string {
  return base64urlEncode(JSON.stringify(proof));
}

/**
 * Make a request with automatic i402 payment handling
 *
 * This is a wrapper around fetch that handles 402 responses
 * by prompting for payment and retrying.
 */
export async function agentFetch(
  url: string | URL,
  options: AgentRequestOptions = {}
): Promise<AgentRequestResult> {
  const {
    resolverConfig = {},
    paymentHandler = consolePaymentHandler,
    maxPaymentRetries: _maxPaymentRetries = 1,
    providerOutput,
    ...fetchOptions
  } = options;

  // Make initial request
  let response = await fetch(url, fetchOptions);

  // Check if payment is required
  if (response.status !== 402) {
    return {
      response,
      paymentRequired: false,
    };
  }

  // Parse i402 requirements
  const requirements = await parseI402FromResponse(response);

  if (requirements.length === 0) {
    // 402 but no i402 options - return as-is
    return {
      response,
      paymentRequired: true,
      requirements: [],
    };
  }

  // Select best requirement
  const requirement = selectRequirement(requirements, resolverConfig);

  if (!requirement) {
    // No suitable requirement found
    return {
      response,
      paymentRequired: true,
      requirements,
    };
  }

  // Determine payment action
  const action = determinePaymentAction(requirement, {
    redirectUrl: providerOutput?.redirectUrl,
    intentUri: providerOutput?.intentUri,
  });

  // Handle payment
  const proof = await paymentHandler.handlePayment(action);

  if (!proof) {
    // Payment not completed
    return {
      response,
      paymentRequired: true,
      requirements,
      requirement,
    };
  }

  // Retry with proof
  const retryHeaders = new Headers(fetchOptions.headers);
  retryHeaders.set("X-I402-PROOF", encodeProofHeader(proof));

  response = await fetch(url, {
    ...fetchOptions,
    headers: retryHeaders,
  });

  return {
    response,
    paymentRequired: true,
    proof,
    requirement,
    requirements,
  };
}

/**
 * Create a payment-aware fetch function with default configuration
 */
export function createAgentFetch(defaultOptions: AgentRequestOptions = {}) {
  return (url: string | URL, options: AgentRequestOptions = {}) =>
    agentFetch(url, { ...defaultOptions, ...options });
}

/**
 * Payment requirement summary for agents
 */
export interface PaymentSummary {
  /** Human-readable amount */
  amount: string;
  /** Resource being paid for */
  resource: string;
  /** Payment description */
  description?: string;
  /** Available providers */
  providers: string[];
  /** Available schemes */
  schemes: string[];
  /** Selected requirement (if any) */
  selected?: I402Requirement;
}

/**
 * Summarize payment requirements for an agent
 */
export function summarizePaymentRequirements(
  requirements: I402Requirement[],
  resolverConfig?: ResolverConfig
): PaymentSummary {
  const selected = selectRequirement(requirements, resolverConfig);
  const first = selected ?? requirements[0];

  return {
    amount: formatAmount(first?.maxAmountRequired ?? "0"),
    resource: first?.resource ?? "unknown",
    description: first?.description,
    providers: [
      ...new Set(
        requirements.map((r) => r.provider).filter((p): p is string => !!p)
      ),
    ],
    schemes: [...new Set(requirements.map((r) => r.scheme))],
    selected: selected ?? undefined,
  };
}
