import type { Request, Response, NextFunction, RequestHandler } from "express";
import {
  toHttp402Body,
  base64urlDecode,
  base64urlEncode,
  type I402Requirement,
  type I402PaymentProof,
  type I402PaymentProofPayload,
} from "@i402/core";

/**
 * x402 v2 header names
 */
export const X402_HEADERS = {
  /** x402 v2 challenge header (402 response) */
  PAYMENT_REQUIRED: "Payment-Required",
  /** x402 v2 proof payload header (retry request) */
  PAYMENT_RESPONSE: "Payment-Response",
  /** x402 v2 signature header (retry request) */
  PAYMENT_SIGNATURE: "Payment-Signature",
  /** Legacy i402 v0.1 proof header */
  LEGACY_PROOF: "X-I402-PROOF",
} as const;

/**
 * Lowercase header names for reading (HTTP headers are case-insensitive)
 */
const HEADER_NAMES_LOWER = {
  PAYMENT_REQUIRED: "payment-required",
  PAYMENT_RESPONSE: "payment-response",
  PAYMENT_SIGNATURE: "payment-signature",
  LEGACY_PROOF: "x-i402-proof",
} as const;

/**
 * Source of the proof header
 */
export type ProofHeaderSource = "v2" | "legacy" | "none";

/**
 * Extended Express Request with i402 properties
 */
export interface I402Request extends Request {
  /** Parsed i402 proof from headers */
  i402Proof?: I402PaymentProof;
  /** Raw proof header value (legacy format) */
  i402ProofRaw?: string;
  /** Source of the proof header */
  i402ProofSource?: ProofHeaderSource;
  /** Raw Payment-Response header (v2) */
  i402PaymentResponse?: string;
  /** Raw Payment-Signature header (v2) */
  i402PaymentSignature?: string;
}

/**
 * Extended Express Response with i402 helpers
 */
export interface I402Response extends Response {
  /**
   * Send a 402 Payment Required response with i402 requirements
   * Emits both x402 v2 headers and JSON body for maximum compatibility
   */
  i402PaymentRequired(requirements: I402Requirement[]): void;
}

/**
 * Middleware configuration
 */
export interface I402MiddlewareConfig {
  /** Header name for the legacy proof (default: X-I402-PROOF) */
  proofHeaderName?: string;
  /** Whether to parse the proof automatically (default: true) */
  parseProof?: boolean;
  /**
   * Emit x402 v2 challenge headers (Payment-Required) in 402 responses
   * @default true
   */
  emitChallengeHeaders?: boolean;
  /**
   * Accept legacy X-I402-PROOF header for backward compatibility
   * @default true
   */
  acceptLegacyProofHeader?: boolean;
}

/**
 * Encode an x402 v2 challenge header value
 */
export function encodeChallengeHeader(requirements: I402Requirement[]): string {
  const payload = {
    x402Version: 2,
    accepts: requirements,
  };
  return base64urlEncode(JSON.stringify(payload));
}

/**
 * Parse a proof from x402 v2 headers (Payment-Response + Payment-Signature)
 */
function parseV2ProofHeaders(
  responseHeader: string,
  signatureHeader: string
): I402PaymentProof | null {
  try {
    const decoded = new TextDecoder().decode(base64urlDecode(responseHeader));
    const payload = JSON.parse(decoded) as I402PaymentProofPayload;

    // Reconstruct the full proof with signature
    return {
      ...payload,
      signature: signatureHeader,
      signatureAlg: "EdDSA",
    };
  } catch {
    return null;
  }
}

/**
 * Parse a proof from legacy X-I402-PROOF header
 */
function parseLegacyProofHeader(proofHeader: string): I402PaymentProof | null {
  try {
    const decoded = new TextDecoder().decode(base64urlDecode(proofHeader));
    return JSON.parse(decoded) as I402PaymentProof;
  } catch {
    return null;
  }
}

/**
 * Create i402 middleware for Express
 *
 * This middleware:
 * - Extracts proof from x402 v2 headers (Payment-Response + Payment-Signature) or legacy X-I402-PROOF
 * - Adds an i402PaymentRequired() helper to the response
 * - Emits x402 v2 challenge headers alongside JSON body
 */
export function i402Middleware(config: I402MiddlewareConfig = {}): RequestHandler {
  const {
    proofHeaderName = "x-i402-proof",
    parseProof = true,
    emitChallengeHeaders = true,
    acceptLegacyProofHeader = true,
  } = config;

  return (req: Request, res: Response, next: NextFunction) => {
    const i402Req = req as I402Request;
    const i402Res = res as I402Response;

    // Initialize proof source as none
    i402Req.i402ProofSource = "none";

    // First, try x402 v2 headers (Payment-Response + Payment-Signature)
    const paymentResponse = req.headers[HEADER_NAMES_LOWER.PAYMENT_RESPONSE];
    const paymentSignature = req.headers[HEADER_NAMES_LOWER.PAYMENT_SIGNATURE];

    if (
      typeof paymentResponse === "string" &&
      paymentResponse.length > 0 &&
      typeof paymentSignature === "string" &&
      paymentSignature.length > 0
    ) {
      i402Req.i402PaymentResponse = paymentResponse;
      i402Req.i402PaymentSignature = paymentSignature;
      i402Req.i402ProofSource = "v2";

      if (parseProof) {
        const proof = parseV2ProofHeaders(paymentResponse, paymentSignature);
        if (proof) {
          i402Req.i402Proof = proof;
        }
      }
    }

    // Fallback to legacy header if v2 not present and legacy is accepted
    if (!i402Req.i402Proof && acceptLegacyProofHeader) {
      const legacyHeader = req.headers[proofHeaderName.toLowerCase()];
      if (typeof legacyHeader === "string" && legacyHeader.length > 0) {
        i402Req.i402ProofRaw = legacyHeader;
        i402Req.i402ProofSource = "legacy";

        if (parseProof) {
          const proof = parseLegacyProofHeader(legacyHeader);
          if (proof) {
            i402Req.i402Proof = proof;
          }
        }
      }
    }

    // Add payment required helper with dual emission
    i402Res.i402PaymentRequired = (requirements: I402Requirement[]) => {
      // Always send JSON body for compatibility
      const body = toHttp402Body(requirements);

      // Emit x402 v2 challenge header if enabled
      if (emitChallengeHeaders) {
        res.setHeader(X402_HEADERS.PAYMENT_REQUIRED, encodeChallengeHeader(requirements));
      }

      res.status(402).json(body);
    };

    next();
  };
}

/**
 * Middleware to require i402 payment proof
 *
 * Returns 402 if no valid proof is present.
 * Call after i402Middleware.
 */
export function requireI402Proof(
  getRequirements: (req: I402Request) => I402Requirement[] | Promise<I402Requirement[]>
): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const i402Req = req as I402Request;
    const i402Res = res as I402Response;

    if (!i402Req.i402Proof) {
      try {
        const requirements = await getRequirements(i402Req);
        i402Res.i402PaymentRequired(requirements);
      } catch (error) {
        next(error);
      }
      return;
    }

    next();
  };
}

/**
 * Parse raw body middleware for webhooks
 *
 * Express needs the raw body to verify webhook signatures.
 * This middleware adds rawBody to the request.
 */
export function rawBodyMiddleware(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.headers["content-type"]?.includes("application/json")) {
      let data = "";
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        data += chunk;
      });
      req.on("end", () => {
        (req as any).rawBody = data;
        try {
          req.body = JSON.parse(data);
        } catch {
          req.body = {};
        }
        next();
      });
    } else {
      next();
    }
  };
}

/**
 * Encode a proof as base64url for the X-I402-PROOF header
 */
export function encodeProofHeader(proof: I402PaymentProof): string {
  const json = JSON.stringify(proof);
  // Use Buffer in Node.js
  return Buffer.from(json).toString("base64url");
}
