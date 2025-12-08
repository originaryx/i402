import { NextRequest, NextResponse } from "next/server";
import {
  buildI402Requirement,
  toHttp402Body,
  base64urlDecode,
  type I402PaymentProof,
} from "@i402/core";

// In-memory storage for demo (use a database in production)
const requirements = new Map<string, ReturnType<typeof buildI402Requirement>>();

/**
 * Parse i402 proof from request header
 */
function parseProofHeader(request: NextRequest): I402PaymentProof | null {
  const header = request.headers.get("X-I402-PROOF");
  if (!header) return null;

  try {
    const decoded = base64urlDecode(header);
    const text = new TextDecoder().decode(decoded);
    return JSON.parse(text) as I402PaymentProof;
  } catch {
    return null;
  }
}

/**
 * Protected API route that requires i402 payment
 *
 * GET /api/report
 * - Without proof: returns 402 with payment requirement
 * - With valid proof: returns the protected resource
 */
export async function GET(request: NextRequest) {
  // Check for payment proof in header
  const proof = parseProofHeader(request);

  if (proof && proof.status === "captured") {
    // Valid proof - return protected resource
    return NextResponse.json({
      success: true,
      data: {
        report: "Premium Analytics Report",
        generatedAt: new Date().toISOString(),
        metrics: {
          users: 12345,
          revenue: 98765,
          growth: "15%",
        },
      },
    });
  }

  // No valid proof - return 402 with requirement
  const baseUrl = process.env.BASE_URL ?? "http://localhost:3001";

  const requirement = buildI402Requirement({
    amountPaise: 50000, // ₹500
    resource: "/api/report",
    payTo: "demo_merchant",
    callback: `${baseUrl}/api/webhook`,
    description: "Premium Analytics Report",
    provider: "mock",
  });

  // Store requirement (in production, persist to database)
  requirements.set(requirement.id, requirement);

  // Return 402 Payment Required
  const body = toHttp402Body([requirement]);

  return NextResponse.json(body, {
    status: 402,
    headers: {
      "Content-Type": "application/json",
    },
  });
}
