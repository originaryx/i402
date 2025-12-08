import type { Request, Response, NextFunction, RequestHandler } from "express";
import {
  toHttp402Body,
  base64urlDecode,
  type I402Requirement,
  type I402PaymentProof,
} from "@i402/core";

/**
 * Extended Express Request with i402 properties
 */
export interface I402Request extends Request {
  /** Parsed i402 proof from X-I402-PROOF header */
  i402Proof?: I402PaymentProof;
  /** Raw proof header value */
  i402ProofRaw?: string;
}

/**
 * Extended Express Response with i402 helpers
 */
export interface I402Response extends Response {
  /**
   * Send a 402 Payment Required response
   */
  i402PaymentRequired(requirements: I402Requirement[]): void;
}

/**
 * Middleware configuration
 */
export interface I402MiddlewareConfig {
  /** Header name for the proof (default: X-I402-PROOF) */
  proofHeaderName?: string;
  /** Whether to parse the proof automatically (default: true) */
  parseProof?: boolean;
}

/**
 * Create i402 middleware for Express
 *
 * This middleware:
 * - Extracts the X-I402-PROOF header
 * - Adds an i402PaymentRequired() helper to the response
 * - Optionally parses the proof JSON
 */
export function i402Middleware(config: I402MiddlewareConfig = {}): RequestHandler {
  const { proofHeaderName = "x-i402-proof", parseProof = true } = config;

  return (req: Request, res: Response, next: NextFunction) => {
    const i402Req = req as I402Request;
    const i402Res = res as I402Response;

    // Extract proof header
    const proofHeader = req.headers[proofHeaderName.toLowerCase()];
    if (typeof proofHeader === "string" && proofHeader.length > 0) {
      i402Req.i402ProofRaw = proofHeader;

      if (parseProof) {
        try {
          // Proof is base64url encoded JSON
          const decoded = new TextDecoder().decode(base64urlDecode(proofHeader));
          i402Req.i402Proof = JSON.parse(decoded) as I402PaymentProof;
        } catch {
          // Invalid proof format - leave as raw string
        }
      }
    }

    // Add payment required helper
    i402Res.i402PaymentRequired = (requirements: I402Requirement[]) => {
      const body = toHttp402Body(requirements);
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
