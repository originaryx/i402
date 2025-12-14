# x402 v2 Interoperability Guide

This document describes how i402 integrates with the x402 protocol, particularly the v2 header-based wire format.

## Overview

i402 is an **x402 `accepts` profile** — it defines India-specific payment requirements that live within the standard x402 `accepts` array. i402 is not a fork of x402; it extends the ecosystem by providing a payment rail for INR domestic transactions.

### What This Means

- i402 requirements use the `scheme` prefix `i402:` (e.g., `i402:upi`, `i402:inr`)
- A 402 response can contain both x402 crypto options AND i402 INR options
- Clients select the option that suits them; i402 clients filter for `i402:*` schemes
- Servers can accept proofs from either rail

## Wire Format: Headers vs Body

### x402 v1 (Body-Based)

The original x402 format sends payment challenges in the response body:

```http
HTTP/1.1 402 Payment Required
Content-Type: application/json

{
  "x402Version": 1,
  "accepts": [
    { "scheme": "x402:base", ... },
    { "scheme": "i402:upi", ... }
  ],
  "error": "Payment required"
}
```

**i402 v0.1** supports this format natively.

### x402 v2 (Header-Based)

x402 v2 moves payment data into standard HTTP headers:

**Challenge (402 Response):**

```http
HTTP/1.1 402 Payment Required
Payment-Required: <base64url-encoded-accepts-payload>
Content-Type: application/json

{ "error": "Payment required" }
```

The `Payment-Required` header contains a base64url-encoded JSON payload:

```json
{
  "x402Version": 2,
  "accepts": [
    { "scheme": "x402:base", ... },
    { "scheme": "i402:upi", ... }
  ]
}
```

**Proof (Retry Request):**

```http
GET /api/resource HTTP/1.1
Payment-Response: <base64url-encoded-proof>
Payment-Signature: <jws-signature>
```

- `Payment-Response`: Base64url-encoded proof payload (JSON)
- `Payment-Signature`: Compact JWS signature over the proof

### Legacy X-* Headers

Earlier x402 versions used `X-PAYMENT-*` headers. These are **deprecated** upstream. i402 does not use or recommend these headers.

## i402 v0.2 Dual-Stack Support

i402 v0.2 implements **dual parsing and dual emission** for full interoperability.

### Parsing Precedence (Client)

When receiving a 402 response, i402 clients parse in this order:

1. **x402 v2 header** (`Payment-Required`) — if present, decode and parse
2. **Fallback to body** — parse JSON body for `accepts` array
3. **Filter to i402** — keep only entries where `scheme.startsWith("i402:")`

```typescript
import { parseI402Challenge } from "@i402/client";

const response = await fetch(url);
if (response.status === 402) {
  // Automatically handles both v1 body and v2 headers
  const requirements = await parseI402Challenge(response);
}
```

### Proof Header Precedence (Client)

When sending a proof, i402 clients support:

1. **x402 v2 headers** (`Payment-Response`, `Payment-Signature`) — preferred
2. **Legacy header** (`X-I402-PROOF`) — for backward compatibility with v0.1 servers

```typescript
import { encodeProofHeaders, encodeProofHeaderLegacy } from "@i402/client";

// v2 style (preferred)
const { response, signature } = encodeProofHeaders(proof);
headers.set("Payment-Response", response);
headers.set("Payment-Signature", signature);

// v0.1 legacy fallback
const legacyHeader = encodeProofHeaderLegacy(proof);
headers.set("X-I402-PROOF", legacyHeader);
```

### Server Emission

i402 servers emit **both** formats by default for maximum compatibility:

```typescript
import { i402Middleware } from "@i402/node";

app.use(
  i402Middleware({
    // Emit Payment-Required header alongside body (default: true)
    emitChallengeHeaders: true,
    // Accept legacy X-I402-PROOF header (default: true)
    acceptLegacyProofHeader: true,
  })
);
```

When `res.i402PaymentRequired(requirements)` is called, it:

1. Sets `Payment-Required` header with base64url-encoded payload
2. Sends JSON body with `accepts` array (v1 format)
3. Sets `x402Version` appropriately

### Proof Extraction Precedence (Server)

When extracting proofs from incoming requests:

1. **x402 v2 headers** (`Payment-Response` + `Payment-Signature`) — preferred
2. **Legacy header** (`X-I402-PROOF`) — if `acceptLegacyProofHeader` is true

## Configuration Options

### Server (`@i402/node`)

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `emitChallengeHeaders` | `boolean` | `true` | Emit `Payment-Required` header on 402 |
| `acceptLegacyProofHeader` | `boolean` | `true` | Accept `X-I402-PROOF` header |

### Client (`@i402/client`)

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `preferV2Headers` | `boolean` | `true` | Send proof via v2 headers |
| `includeLegacyHeader` | `boolean` | `false` | Also send legacy header |

## Mixed `accepts` Example

A 402 response can contain multiple payment options:

```json
{
  "x402Version": 2,
  "accepts": [
    {
      "scheme": "x402:base",
      "network": "base-sepolia",
      "maxAmountRequired": "1000000",
      "asset": "0x...",
      "payTo": "0x..."
    },
    {
      "scheme": "i402:upi",
      "network": "in.upi",
      "maxAmountRequired": "50000",
      "currency": "INR",
      "payTo": "merchant@upi",
      "provider": "razorpay"
    }
  ]
}
```

An x402 client would select the `x402:base` option and pay with crypto. An i402 client would filter to the `i402:upi` option and pay with UPI.

## Recommended Deployment

For production deployments, we recommend:

1. **Emit both** — Set `emitChallengeHeaders: true` and include body payload
2. **Accept both** — Set `acceptLegacyProofHeader: true` for transition period
3. **Log header usage** — Monitor which format clients use to inform deprecation timeline

## Not In Scope

i402 v0.2 focuses on wire format interoperability. The following are **not** in scope:

- **Foreign exchange** — No INR-to-USDC bridge
- **Cross-border payments** — India domestic only
- **Custody** — i402 never holds user funds
- **Settlement finality** — Handled by licensed Indian payment providers

## Facilitator Integration

For x402 servers that want to integrate i402 as a rail without learning i402 internals, use `@i402/facilitator`:

```typescript
import { createFacilitator } from "@i402/facilitator";

const facilitator = createFacilitator({
  providers: providerRegistry,
  storage: storageAdapter,
});

// x402-style lifecycle endpoints
app.post("/verify", facilitator.verify);
app.post("/settle", facilitator.settle);
```

The facilitator exposes the same lifecycle that x402 servers expect:

- `verify(proof)` → `{ status: "valid" | "invalid" | "pending", reason?: string }`
- `settle(proof)` → `{ status: "settled" | "pending" | "failed", receiptId?: string }`

This maps cleanly onto UPI's async settlement model while presenting a familiar interface to x402 integrators.

## Header Encoding Details

### `Payment-Required` Header

```
Payment-Required: <base64url(json)>
```

The JSON payload contains:

```typescript
{
  x402Version: 2,
  accepts: I402Requirement[]
}
```

### `Payment-Response` Header

```
Payment-Response: <base64url(json)>
```

The JSON payload is the proof payload (without signature fields):

```typescript
{
  requirementId: string,
  provider: string,
  providerPaymentId: string,
  status: "authorized" | "captured" | "failed",
  amountPaid: string,
  currency: string,
  paidAt: string,
  idempotencyKey: string,
  metadata?: object
}
```

### `Payment-Signature` Header

```
Payment-Signature: <compact-jws>
```

The compact JWS format: `base64url(header).base64url(payload).base64url(signature)`

The payload in the JWS MUST match the payload in `Payment-Response`.

## Migration Guide

### From i402 v0.1

i402 v0.2 is backward compatible. No changes required for existing deployments.

To opt into v2 header emission (recommended):

```typescript
// v0.1 config (still works)
app.use(i402Middleware());

// v0.2 config (explicit)
app.use(
  i402Middleware({
    emitChallengeHeaders: true, // default in v0.2
    acceptLegacyProofHeader: true, // default
  })
);
```

### For x402 Integrators

If you're integrating i402 as a rail in an x402 server:

1. Include `i402:*` options in your `accepts` array
2. Use `@i402/facilitator` for verify/settle lifecycle
3. Configure webhook endpoints for async settlement notifications

## References

- [x402 Protocol](https://github.com/coinbase/x402) — The x402 specification
- [i402 SPEC.md](../SPEC.md) — i402 protocol specification
- [RFC 7807](https://tools.ietf.org/html/rfc7807) — Problem Details for HTTP APIs
