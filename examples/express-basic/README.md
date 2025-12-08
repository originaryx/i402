# i402 Express Basic Example

A minimal Express.js example demonstrating the i402 payment flow.

## Overview

This example shows:

1. An Express server with a protected endpoint that returns 402
2. i402 middleware for handling payment requirements
3. Webhook handler for processing payment notifications
4. A demo client that simulates the full payment flow

## Quick Start

```bash
# From the repo root
pnpm install
pnpm build

# Start the server
pnpm --filter @i402/example-express-basic dev

# In another terminal, run the client
pnpm --filter @i402/example-express-basic client
```

## Environment Variables

For local development, no environment variables are required. For production with real providers:

```bash
# Razorpay configuration
export RAZORPAY_KEY_ID=rzp_test_xxxx
export RAZORPAY_KEY_SECRET=your_secret
export RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

# Cashfree configuration
export CASHFREE_APP_ID=your_app_id
export CASHFREE_SECRET_KEY=your_secret
export CASHFREE_WEBHOOK_SECRET=your_webhook_secret

# Server configuration
export PORT=3000
export BASE_URL=https://your-domain.com
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/api/report` | Protected resource (returns 402) |
| POST | `/i402/webhook` | Webhook for payment notifications |
| POST | `/demo/pay/:id` | Simulate payment (for demo) |

## Flow

1. **Client requests resource**: `GET /api/report`

2. **Server returns 402** with i402 requirement:
   ```json
   {
     "x402Version": 1,
     "accepts": [
       {
         "scheme": "i402:upi",
         "maxAmountRequired": "50000",
         ...
       }
     ]
   }
   ```

3. **Client initiates payment** via provider (simulated in demo)

4. **Provider sends webhook** to `/i402/webhook`

5. **Server generates receipt** and stores it

6. **Client retries with proof**:
   ```
   GET /api/report
   X-I402-PROOF: <base64url-encoded-proof>
   ```

7. **Server validates proof** and returns the resource

## Testing with curl

```bash
# 1. Request protected resource (get 402)
curl http://localhost:3000/api/report

# 2. Note the requirement ID from the response, then simulate payment
curl -X POST http://localhost:3000/demo/pay/<requirement-id>

# 3. Use the proofForHeader from the response to access the resource
curl -H "X-I402-PROOF: <proof>" http://localhost:3000/api/report
```

## Files

- `src/server.ts` - Express server with i402 middleware
- `src/client.ts` - Demo client showing the full flow

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `BASE_URL` | `http://localhost:3000` | Base URL for callbacks |

## Production Integration

This example uses in-memory storage. For production, replace these components:

### 1. Database Storage

Replace the `WebhookStorage` implementation with your database:

```typescript
// Instead of in-memory Maps, use your database
const storage: WebhookStorage = {
  async findRequirement(correlationId: string) {
    // Query your database
    return db.requirements.findUnique({ where: { id: correlationId } });
  },
  async saveReceipt(receipt: I402Receipt) {
    // Store in your database
    await db.receipts.create({ data: receipt });
  },
  async markRequirementFulfilled(requirementId: string, receipt: I402Receipt) {
    await db.requirements.update({
      where: { id: requirementId },
      data: { status: 'fulfilled', receiptId: receipt.id }
    });
  },
};
```

### 2. Replay Cache

Replace in-memory `ReplayCache` with Redis for multi-instance deployments:

```typescript
import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL);

const replayCache: ReplayCache = {
  async has(key: string) {
    return (await redis.exists(key)) === 1;
  },
  async set(key: string, value: unknown, ttlMs: number) {
    await redis.set(key, JSON.stringify(value), "PX", ttlMs);
  },
  async get(key: string) {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  },
  async delete(key: string) {
    return (await redis.del(key)) === 1;
  },
};
```

### 3. Key Management

Replace ephemeral key generation with secure key storage:

```typescript
// Load from environment or secrets manager
const privateKey = base64urlDecode(process.env.I402_PRIVATE_KEY!);
const keyPair = await importKeyPair(privateKey, "prod-key-2024-06");

// Serve JWKS at .well-known/jwks.json
app.get("/.well-known/jwks.json", (req, res) => {
  res.json(exportJWKS([keyPair]));
});
```

### 4. Real Providers

Switch from mock to real providers:

```typescript
import { createRazorpayProvider, createCashfreeProvider } from "@i402/node";

const registry = createProviderRegistry();

registry.register(createRazorpayProvider({
  apiKey: process.env.RAZORPAY_KEY_ID!,
  apiSecret: process.env.RAZORPAY_KEY_SECRET!,
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET!,
}));

registry.register(createCashfreeProvider({
  apiKey: process.env.CASHFREE_APP_ID!,
  apiSecret: process.env.CASHFREE_SECRET_KEY!,
  webhookSecret: process.env.CASHFREE_WEBHOOK_SECRET!,
}));
```

See [docs/keys-and-jwks.md](../../docs/keys-and-jwks.md) for detailed key management guidance.
