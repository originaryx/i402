/**
 * LangChain-style agent example for i402
 *
 * This demonstrates how an AI agent can:
 * 1. Fetch a protected API endpoint
 * 2. Detect a 402 Payment Required response
 * 3. Parse i402 requirements
 * 4. Make a payment decision
 */

import {
  parseI402FromBody,
  selectRequirement,
  formatAmount,
  getAvailableProviders,
} from "@i402/client";

// Configuration
const TARGET_URL = process.env.TARGET_URL || "http://localhost:3000/api/report";
const MAX_BUDGET_PAISE = parseInt(process.env.MAX_BUDGET_PAISE || "100000", 10);

interface AgentContext {
  url: string;
  maxBudget: number;
  preferredProvider?: string;
}

interface AgentDecision {
  action: "pay" | "skip" | "error";
  reason: string;
  requirement?: {
    id: string;
    amount: string;
    provider: string;
    scheme: string;
  };
}

/**
 * Agent tool: Fetch a URL and handle 402 responses
 */
async function fetchWithPaymentAwareness(
  url: string
): Promise<{ status: number; data: unknown }> {
  console.log(`\n🔍 Agent: Fetching ${url}...`);

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
  });

  const data = await response.json();

  return {
    status: response.status,
    data,
  };
}

/**
 * Agent tool: Analyze 402 response and decide on payment
 */
function analyzePaymentRequirement(
  body: unknown,
  context: AgentContext
): AgentDecision {
  console.log("\n🧠 Agent: Analyzing payment requirements...");

  // Parse i402 requirements from the 402 response body
  const requirements = parseI402FromBody(body);

  if (requirements.length === 0) {
    return {
      action: "error",
      reason: "No valid i402 payment options found in 402 response",
    };
  }

  // Log available options
  const providers = getAvailableProviders(requirements);
  console.log(`   Available providers: ${providers.join(", ") || "none specified"}`);
  console.log(`   Number of payment options: ${requirements.length}`);

  // Select the best requirement based on context
  const selected = selectRequirement(requirements, {
    maxAmount: context.maxBudget,
    preferredProvider: context.preferredProvider,
  });

  if (!selected) {
    return {
      action: "skip",
      reason: `All payment options exceed budget of ${formatAmount(context.maxBudget)}`,
    };
  }

  const amount = formatAmount(selected.maxAmountRequired);
  const provider = selected.provider || "unspecified";

  return {
    action: "pay",
    reason: `Found acceptable payment option within budget`,
    requirement: {
      id: selected.id,
      amount,
      provider,
      scheme: selected.scheme,
    },
  };
}

/**
 * Main agent loop
 */
async function runAgent(): Promise<void> {
  console.log("═══════════════════════════════════════════════════════════");
  console.log("  i402 Payment-Aware Agent");
  console.log("═══════════════════════════════════════════════════════════");
  console.log(`\n📋 Configuration:`);
  console.log(`   Target URL: ${TARGET_URL}`);
  console.log(`   Max Budget: ${formatAmount(MAX_BUDGET_PAISE)}`);

  const context: AgentContext = {
    url: TARGET_URL,
    maxBudget: MAX_BUDGET_PAISE,
  };

  try {
    // Step 1: Fetch the protected resource
    const { status, data } = await fetchWithPaymentAwareness(context.url);

    // Step 2: Handle the response
    if (status === 200) {
      console.log("\n✅ Agent: Resource accessed successfully!");
      console.log("   Response:", JSON.stringify(data, null, 2));
      return;
    }

    if (status !== 402) {
      console.log(`\n❌ Agent: Unexpected status ${status}`);
      console.log("   Response:", JSON.stringify(data, null, 2));
      return;
    }

    // Step 3: We got a 402 - analyze payment requirements
    console.log("\n💰 Agent: Received 402 Payment Required");

    const decision = analyzePaymentRequirement(data, context);

    // Step 4: Act on the decision
    switch (decision.action) {
      case "pay":
        console.log("\n🎯 Agent Decision: WOULD PAY");
        console.log(`   Amount: ${decision.requirement!.amount}`);
        console.log(`   Provider: ${decision.requirement!.provider}`);
        console.log(`   Scheme: ${decision.requirement!.scheme}`);
        console.log(`   Requirement ID: ${decision.requirement!.id}`);
        console.log("\n   [In production, agent would initiate payment here]");
        break;

      case "skip":
        console.log("\n⏭️  Agent Decision: SKIP");
        console.log(`   Reason: ${decision.reason}`);
        break;

      case "error":
        console.log("\n❌ Agent Decision: ERROR");
        console.log(`   Reason: ${decision.reason}`);
        break;
    }
  } catch (error) {
    console.error("\n💥 Agent Error:", error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

// Run the agent
runAgent().catch(console.error);
