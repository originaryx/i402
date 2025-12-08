# i402 Next.js API Route Example

A minimal Next.js App Router example demonstrating i402 payment-protected API routes.

## Overview

This example shows how to:

1. Protect a Next.js API route with i402 payment requirements
2. Parse payment proofs from request headers
3. Return 402 responses with i402 requirement payloads

## Quick Start

```bash
# From the repo root
pnpm install
pnpm build

# Start the Next.js server (runs on port 3001)
pnpm --filter @i402/example-nextjs-api-route dev
```

## Try It

```bash
# Request the protected endpoint
curl http://localhost:3001/api/report

# Response: 402 with i402 requirement
{
  "x402Version": 1,
  "accepts": [{
    "scheme": "i402:upi",
    "network": "in.upi",
    "maxAmountRequired": "50000",
    ...
  }]
}
```

## Files

- `app/api/report/route.ts` - Protected API route with i402
- `app/page.tsx` - Minimal home page
- `app/layout.tsx` - Root layout

## How It Works

1. Client requests `/api/report`
2. Server checks for `X-I402-PROOF` header
3. Without proof: returns 402 with payment requirement
4. With valid proof: returns the protected resource

## Production Considerations

This example uses in-memory storage. For production:

- Persist requirements to a database
- Implement webhook handler for payment notifications
- Use proper key management for receipt signing
- See `examples/express-basic` for a complete implementation

## Learn More

- [i402 Specification](../../SPEC.md)
- [Express Example](../express-basic/) - Full implementation with webhooks
- [Key Management Guide](../../docs/keys-and-jwks.md)
