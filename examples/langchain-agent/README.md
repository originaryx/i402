# i402 LangChain-Style Agent Example

This example demonstrates how an AI agent can interact with i402-protected APIs. The agent:

1. Fetches a protected endpoint
2. Detects 402 Payment Required responses
3. Parses i402 payment requirements
4. Makes informed payment decisions based on budget constraints

## Prerequisites

Start the express-basic server first:

```bash
cd ../express-basic
pnpm install
pnpm dev
```

## Running the Agent

```bash
# Install dependencies
pnpm install

# Run with tsx (development)
pnpm dev

# Or build and run
pnpm build
pnpm start
```

## Configuration

Environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `TARGET_URL` | `http://localhost:3000/api/report` | The protected endpoint to fetch |
| `MAX_BUDGET_PAISE` | `100000` | Maximum amount the agent will pay (in paise) |

Example with custom configuration:

```bash
TARGET_URL=http://localhost:3000/api/report MAX_BUDGET_PAISE=50000 pnpm dev
```

## Example Output

```
═══════════════════════════════════════════════════════════
  i402 Payment-Aware Agent
═══════════════════════════════════════════════════════════

📋 Configuration:
   Target URL: http://localhost:3000/api/report
   Max Budget: ₹1,000.00

🔍 Agent: Fetching http://localhost:3000/api/report...

💰 Agent: Received 402 Payment Required

🧠 Agent: Analyzing payment requirements...
   Available providers: mock
   Number of payment options: 1

🎯 Agent Decision: WOULD PAY
   Amount: ₹500.00
   Provider: mock
   Scheme: i402:upi
   Requirement ID: req_abc123

   [In production, agent would initiate payment here]
```

## Integration with LangChain

This example shows the core pattern. To integrate with LangChain:

```typescript
import { Tool } from "langchain/tools";
import { parseI402FromBody, selectRequirement } from "@i402/client";

class PaymentAwareFetchTool extends Tool {
  name = "payment_aware_fetch";
  description = "Fetches a URL, handling 402 Payment Required responses";

  async _call(url: string): Promise<string> {
    const response = await fetch(url);

    if (response.status === 402) {
      const body = await response.json();
      const requirements = parseI402FromBody(body);
      const selected = selectRequirement(requirements);

      if (selected) {
        return `Payment required: ${selected.maxAmountRequired} paise via ${selected.provider}`;
      }
    }

    return await response.text();
  }
}
```

## Learn More

- [i402 Documentation](https://github.com/anthropics/i402)
- [Keys and JWKS Guide](../../docs/keys-and-jwks.md)
- [Express Basic Example](../express-basic/)
