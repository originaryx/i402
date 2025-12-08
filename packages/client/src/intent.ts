import type { I402Requirement } from "@i402/core";

/**
 * UPI intent parameters
 */
export interface UPIIntentParams {
  /** Payee VPA (UPI ID) */
  pa: string;
  /** Payee name */
  pn?: string;
  /** Transaction amount */
  am?: string;
  /** Currency (default: INR) */
  cu?: string;
  /** Transaction note */
  tn?: string;
  /** Transaction reference ID */
  tr?: string;
  /** Merchant category code */
  mc?: string;
  /** URL for callback */
  url?: string;
}

/**
 * Build a UPI intent URI from parameters
 */
export function buildUPIIntent(params: UPIIntentParams): string {
  const searchParams = new URLSearchParams();

  searchParams.set("pa", params.pa);

  if (params.pn) searchParams.set("pn", params.pn);
  if (params.am) searchParams.set("am", params.am);
  if (params.cu) searchParams.set("cu", params.cu ?? "INR");
  if (params.tn) searchParams.set("tn", params.tn);
  if (params.tr) searchParams.set("tr", params.tr);
  if (params.mc) searchParams.set("mc", params.mc);
  if (params.url) searchParams.set("url", params.url);

  return `upi://pay?${searchParams.toString()}`;
}

/**
 * Build a UPI intent from an i402 requirement
 *
 * Note: The VPA must be provided separately as i402 requirements
 * use merchant handles, not raw VPAs.
 */
export function buildUPIIntentFromRequirement(
  requirement: I402Requirement,
  vpa: string,
  merchantName?: string
): string {
  const amountRupees = (Number(requirement.maxAmountRequired) / 100).toFixed(2);

  return buildUPIIntent({
    pa: vpa,
    pn: merchantName ?? requirement.payTo,
    am: amountRupees,
    cu: requirement.currency,
    tn: requirement.description ?? `Payment for ${requirement.resource}`,
    tr: requirement.id,
  });
}

/**
 * Payment action result
 */
export interface PaymentAction {
  /** Type of action */
  type: "redirect" | "intent" | "qr" | "manual";
  /** URL or URI for the action */
  url?: string;
  /** Intent URI for mobile deep linking */
  intentUri?: string;
  /** Data for QR code generation */
  qrData?: string;
  /** Instructions for manual payment */
  instructions?: string;
  /** The original requirement */
  requirement: I402Requirement;
}

/**
 * Determine the best payment action for a requirement
 */
export function determinePaymentAction(
  requirement: I402Requirement,
  options: {
    /** URL from provider's createPayment response */
    redirectUrl?: string;
    /** Intent URI from provider's createPayment response */
    intentUri?: string;
    /** VPA for UPI payments */
    vpa?: string;
    /** Merchant name */
    merchantName?: string;
    /** Platform hint */
    platform?: "mobile" | "desktop" | "auto";
  } = {}
): PaymentAction {
  const { redirectUrl, intentUri, vpa, merchantName, platform = "auto" } = options;

  // If we have an intent URI and platform is mobile, use it
  if (intentUri && (platform === "mobile" || platform === "auto")) {
    return {
      type: "intent",
      intentUri,
      url: redirectUrl,
      requirement,
    };
  }

  // If we have a redirect URL, use it
  if (redirectUrl) {
    return {
      type: "redirect",
      url: redirectUrl,
      requirement,
    };
  }

  // If we have a VPA and it's a UPI scheme, build an intent
  if (vpa && requirement.scheme === "i402:upi") {
    const intent = buildUPIIntentFromRequirement(requirement, vpa, merchantName);
    return {
      type: "intent",
      intentUri: intent,
      qrData: intent,
      requirement,
    };
  }

  // Fallback: manual instructions
  return {
    type: "manual",
    instructions: `Please pay ${Number(requirement.maxAmountRequired) / 100} ${requirement.currency} to ${requirement.payTo}`,
    requirement,
  };
}

/**
 * Check if a URI is a valid UPI intent
 */
export function isValidUPIIntent(uri: string): boolean {
  try {
    const url = new URL(uri);
    return url.protocol === "upi:" && url.searchParams.has("pa");
  } catch {
    return false;
  }
}

/**
 * Parse a UPI intent URI into parameters
 */
export function parseUPIIntent(uri: string): UPIIntentParams | null {
  try {
    const url = new URL(uri);
    if (url.protocol !== "upi:") {
      return null;
    }

    const pa = url.searchParams.get("pa");
    if (!pa) {
      return null;
    }

    return {
      pa,
      pn: url.searchParams.get("pn") ?? undefined,
      am: url.searchParams.get("am") ?? undefined,
      cu: url.searchParams.get("cu") ?? undefined,
      tn: url.searchParams.get("tn") ?? undefined,
      tr: url.searchParams.get("tr") ?? undefined,
      mc: url.searchParams.get("mc") ?? undefined,
      url: url.searchParams.get("url") ?? undefined,
    };
  } catch {
    return null;
  }
}
