/**
 * Demo client that shows the full i402 payment flow
 *
 * Usage: pnpm --filter @i402/example-express-basic client
 *
 * Make sure the server is running first:
 *   pnpm --filter @i402/example-express-basic dev
 */

import { parseI402FromResponse, selectRequirement, formatAmount } from "@i402/client";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  console.log("=== i402 Client Demo ===\n");

  // Step 1: Request the protected resource
  console.log("Step 1: Requesting protected resource...");
  const response1 = await fetch(`${BASE_URL}/api/report`);

  console.log(`Response status: ${response1.status}`);

  if (response1.status !== 402) {
    console.log("Expected 402, got:", response1.status);
    const data = await response1.json();
    console.log("Data:", JSON.stringify(data, null, 2));
    return;
  }

  // Step 2: Parse the 402 response
  console.log("\nStep 2: Parsing 402 response...");
  const requirements = await parseI402FromResponse(response1);

  if (requirements.length === 0) {
    console.log("No i402 requirements found in response");
    return;
  }

  console.log(`Found ${requirements.length} payment option(s):`);
  for (const req of requirements) {
    console.log(
      `  - ${req.scheme}: ${formatAmount(req.maxAmountRequired)} (${req.provider ?? "any"})`
    );
  }

  // Step 3: Select a requirement
  console.log("\nStep 3: Selecting payment option...");
  const selected = selectRequirement(requirements, {
    preferredScheme: "i402:upi",
  });

  if (!selected) {
    console.log("No suitable payment option found");
    return;
  }

  console.log(`Selected: ${selected.scheme} via ${selected.provider}`);
  console.log(`Amount: ${formatAmount(selected.maxAmountRequired)}`);
  console.log(`Resource: ${selected.resource}`);
  console.log(`Requirement ID: ${selected.id}`);

  // Step 4: Simulate payment (in real scenario, user would pay via UPI app)
  console.log("\nStep 4: Simulating payment...");
  const payResponse = await fetch(`${BASE_URL}/demo/pay/${selected.id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  if (!payResponse.ok) {
    console.log("Payment simulation failed:", await payResponse.text());
    return;
  }

  const payResult = (await payResponse.json()) as {
    success: boolean;
    receipt: { id: string; proof: Record<string, unknown> };
    proofForHeader: string;
  };
  console.log("Payment successful!");
  console.log(`Receipt ID: ${payResult.receipt.id}`);

  // Step 5: Retry request with proof
  console.log("\nStep 5: Retrying request with proof...");

  // Use the pre-encoded proof from the payment response
  const response2 = await fetch(`${BASE_URL}/api/report`, {
    headers: {
      "X-I402-PROOF": payResult.proofForHeader,
    },
  });

  console.log(`Response status: ${response2.status}`);

  if (response2.ok) {
    const data = await response2.json();
    console.log("\n=== Success! ===");
    console.log("Report data:", JSON.stringify(data, null, 2));
  } else {
    console.log("Request failed:", await response2.text());
  }
}

main().catch(console.error);
