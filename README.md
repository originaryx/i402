# i402

An India rails payment profile for x402 over HTTP 402.

[![CI](https://github.com/originaryx/i402/actions/workflows/ci.yml/badge.svg)](https://github.com/originaryx/i402/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

## What is i402?

i402 is an open specification and TypeScript implementation that brings HTTP 402 (Payment Required) to Indian payment rails. It is designed to be compatible with [x402](https://github.com/coinbase/x402) and to work alongside it.

When a server requires payment, it responds with HTTP 402 and a JSON body containing payment options. i402 defines how to express INR payment requirements using UPI, cards, and other Indian payment methods within this response.

```json
{
  "x402Version": 1,
  "accepts": [
    {
      "scheme": "i402:upi",
      "network": "in.upi",
      "maxAmountRequired": "50000",
      "resource": "/api/report",
      "provider": "razorpay"
    }
  ]
}
```

## Key Features

- **x402 Compatible**: i402 requirements are entries in the standard x402 `accepts` array
- **Provider Agnostic**: Works with Razorpay, Cashfree, and other Indian payment aggregators
- **Type Safe**: Full TypeScript support with strict types
- **Signed Receipts**: Cryptographic proof of payment using Ed25519
- **Agent Friendly**: Built for AI agents and automated systems

## Status

> **v0.2 - Experimental**
>
> - India domestic INR P2M (person-to-merchant) only
> - No foreign exchange or cross-border payments
> - No custody of user funds
> - Provider adapters are reference implementations, not endorsements
>
> **v0.2 adds:** x402 v2 header interop (`Payment-Required`, `Payment-Response`, `Payment-Signature`)

## Compatibility

i402 is an **x402 `accepts` profile**, not a fork. i402 requirements are entries in the standard x402 `accepts` array with scheme prefix `i402:`.

| Feature | Status |
|---------|--------|
| x402 v1 JSON body challenge (`accepts` array) | ✅ Supported |
| x402 v2 header-based challenge (`Payment-Required`) | ✅ Supported (v0.2) |
| x402 v2 header-based proof (`Payment-Response`, `Payment-Signature`) | ✅ Supported (v0.2) |
| Legacy x402 `X-PAYMENT*` headers | ⚠️ Deprecated upstream |
| i402 schemes (`i402:upi`, `i402:inr`) | ✅ Native |

See [docs/x402-v2-interop.md](docs/x402-v2-interop.md) for detailed interop documentation.

## Quick Start

### Installation

```bash
npm install @i402/core @i402/node @i402/client
# or
pnpm add @i402/core @i402/node @i402/client
```

### Minimal Server Example

```typescript
import express from "express";
import { buildI402Requirement } from "@i402/core";
import { i402Middleware, type I402Request, type I402Response } from "@i402/node";

const app = express();
app.use(i402Middleware());

// Protected endpoint - returns 402 if no valid payment proof
app.get("/api/report", (req: I402Request, res: I402Response) => {
  // If client provided a valid proof, serve the resource
  if (req.i402Proof && req.i402Proof.status === "captured") {
    return res.json({ data: "Premium report data" });
  }

  // Otherwise, return 402 with payment requirement
  const requirement = buildI402Requirement({
    amountPaise: 50000, // ₹500.00
    resource: "/api/report",
    payTo: "merchant_123",
    callback: "https://api.example.com/i402/webhook",
    provider: "razorpay",
  });

  res.i402PaymentRequired([requirement]);
});

app.listen(3000);
```

### Minimal Client Example

```typescript
import {
  parseI402FromResponse,
  selectRequirement,
  formatAmount,
  buildUPIIntent,
} from "@i402/client";

async function fetchWithPayment(url: string) {
  const response = await fetch(url);

  if (response.status === 402) {
    // Parse i402 requirements from 402 response
    const requirements = await parseI402FromResponse(response);
    const selected = selectRequirement(requirements, {
      preferredScheme: "i402:upi",
    });

    if (!selected) {
      throw new Error("No suitable payment option found");
    }

    console.log(`Payment required: ${formatAmount(selected.maxAmountRequired)}`);

    // Build UPI intent URI for mobile payment
    const upiUri = buildUPIIntent({
      pa: "merchant@upi",
      pn: "Merchant Name",
      am: (Number(selected.maxAmountRequired) / 100).toFixed(2),
      tn: selected.id,
    });

    console.log(`Pay via UPI: ${upiUri}`);
    // After payment completes, webhook triggers receipt generation
    // Then retry with proof header
  }

  return response;
}
```

## Packages

| Package | Description |
|---------|-------------|
| `@i402/core` | Core types, validation, and crypto primitives |
| `@i402/node` | Node.js server library with provider adapters |
| `@i402/client` | Client library for parsing and resolving requirements |
| `@i402/facilitator` | x402-compatible facilitator service for verify/settle lifecycle |

## Provider Adapters

i402 includes adapters for popular Indian payment aggregators:

- **Razorpay** – Reference adapter with order creation and webhook handling
- **Cashfree** – Reference adapter for payment gateway flows
- **Mock** – For testing and development

Adding a new provider? See [CONTRIBUTING.md](CONTRIBUTING.md).

## How It Works

```text
┌────────┐     1. GET /api/resource      ┌────────┐
│        │ ─────────────────────────────▶│        │
│ Client │                               │ Server │
│        │◀───────────────────────────── │        │
└────────┘     2. 402 + i402 requirement └────────┘
    │                                         ▲
    │ 3. Pay via UPI/Card                     │
    ▼                                         │
┌────────┐     4. Webhook notification   ┌────────┐
│Payment │ ─────────────────────────────▶│Webhook │
│Provider│                               │Handler │
└────────┘                               └────────┘
    │                                         │
    │                                         │ 5. Generate receipt
    │                                         ▼
┌────────┐     6. Retry with proof       ┌────────┐
│        │ ─────────────────────────────▶│        │
│ Client │                               │ Server │
│        │◀───────────────────────────── │        │
└────────┘     7. 200 + resource         └────────┘
```

## Documentation

- [**SPEC.md**](SPEC.md) - Complete protocol specification
- [**ROADMAP.md**](ROADMAP.md) - Development roadmap and planned features
- [**docs/x402-v2-interop.md**](docs/x402-v2-interop.md) - x402 v2 header interop guide
- [**docs/keys-and-jwks.md**](docs/keys-and-jwks.md) - Key management and JWKS guide
- [**docs/flows/basic-flow.md**](docs/flows/basic-flow.md) - Payment flow sequence diagrams
- [**Examples**](examples/) - Working code examples
- [**CONTRIBUTING.md**](CONTRIBUTING.md) - Contribution guidelines

## Design Principles

1. **Protocol, not product**: i402 is a neutral specification
2. **x402 native**: Works as an extension to the x402 ecosystem
3. **Regulatory aware**: Intended for domestic INR flows via licensed Indian providers; integrators remain responsible for regulatory compliance
4. **No custody**: Libraries never hold user funds

## License

Apache 2.0 - See [LICENSE](LICENSE) for details.

## Governance

i402 is currently stewarded by [Originary](https://www.originary.xyz) as a neutral, open-source project. We welcome contributions from the community.

i402 is an independent community project and is not affiliated with or endorsed by Coinbase, Cloudflare, or the x402 Foundation.

---

*i402 is not affiliated with any payment provider. Razorpay, Cashfree, and other provider names are trademarks of their respective owners.*
