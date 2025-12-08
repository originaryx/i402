# i402 Basic Payment Flow

This document describes the standard i402 payment flow with sequence diagrams.

## Overview

The i402 flow follows a challenge-response pattern:

1. Client requests a protected resource
2. Server responds with 402 and payment requirements
3. Client initiates payment through a provider
4. Provider notifies server via webhook
5. Server generates a signed receipt
6. Client retries with the receipt as proof
7. Server verifies proof and serves the resource

## Sequence Diagram

```
┌────────┐          ┌────────┐          ┌────────┐          ┌────────┐
│ Client │          │ Server │          │Provider│          │  User  │
└───┬────┘          └───┬────┘          └───┬────┘          └───┬────┘
    │                   │                   │                   │
    │  GET /api/report  │                   │                   │
    │──────────────────▶│                   │                   │
    │                   │                   │                   │
    │  402 Payment Required                 │                   │
    │  + i402 requirement                   │                   │
    │◀──────────────────│                   │                   │
    │                   │                   │                   │
    │  Parse requirement│                   │                   │
    │  Build UPI intent │                   │                   │
    │───────────────────────────────────────────────────────────▶
    │                   │                   │    Show payment   │
    │                   │                   │    (UPI app)      │
    │                   │                   │◀──────────────────│
    │                   │                   │                   │
    │                   │                   │    Confirm        │
    │                   │                   │◀──────────────────│
    │                   │                   │                   │
    │                   │   POST /webhook   │                   │
    │                   │   (payment.captured)                  │
    │                   │◀──────────────────│                   │
    │                   │                   │                   │
    │                   │   200 OK          │                   │
    │                   │──────────────────▶│                   │
    │                   │                   │                   │
    │   Payment complete│                   │                   │
    │   (redirect/callback)                 │                   │
    │◀──────────────────────────────────────│                   │
    │                   │                   │                   │
    │  GET /api/report  │                   │                   │
    │  + X-Payment-Proof│                   │                   │
    │──────────────────▶│                   │                   │
    │                   │                   │                   │
    │  Verify proof     │                   │                   │
    │  (signature check)│                   │                   │
    │                   │                   │                   │
    │  200 OK           │                   │                   │
    │  + report data    │                   │                   │
    │◀──────────────────│                   │                   │
    │                   │                   │                   │
```

## Detailed Steps

### 1. Initial Request

The client makes a request to a protected resource without any payment proof:

```http
GET /api/report HTTP/1.1
Host: api.example.com
Accept: application/json
```

### 2. Payment Required Response

The server responds with HTTP 402 and an i402 requirement in the body:

```http
HTTP/1.1 402 Payment Required
Content-Type: application/json

{
  "x402Version": 1,
  "accepts": [
    {
      "scheme": "i402:upi",
      "network": "in.upi",
      "maxAmountRequired": "50000",
      "resource": "/api/report",
      "id": "req_abc123",
      "provider": "razorpay",
      "payTo": "merchant_xyz",
      "callback": "https://api.example.com/i402/webhook",
      "description": "Premium Analytics Report",
      "expiresAt": "2024-12-08T12:00:00Z"
    }
  ]
}
```

### 3. Client Parses Requirement

The client uses `@i402/client` to parse and select a payment option:

```typescript
import { parseI402FromBody, selectRequirement } from "@i402/client";

const requirements = parseI402FromBody(responseBody);
const selected = selectRequirement(requirements, {
  preferredScheme: "i402:upi",
  maxAmount: 100000,
});
```

### 4. Payment Initiation

For UPI payments, the client builds an intent URI:

```typescript
import { buildUPIIntent } from "@i402/client";

const upiUri = buildUPIIntent({
  pa: "merchant@upi",
  pn: "Merchant Name",
  am: "500.00",
  tn: selected.id,
  cu: "INR",
});
// upi://pay?pa=merchant%40upi&pn=Merchant+Name&am=500.00&tn=req_abc123&cu=INR
```

### 5. Webhook Notification

When payment completes, the provider sends a webhook:

```http
POST /i402/webhook HTTP/1.1
Host: api.example.com
Content-Type: application/json
X-Razorpay-Signature: sha256=...

{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_xyz789",
        "order_id": "order_abc123",
        "amount": 50000,
        "status": "captured"
      }
    }
  }
}
```

### 6. Receipt Generation

The server verifies the webhook and generates a signed receipt:

```typescript
import { createReceipt, signReceipt } from "@i402/core";

const receipt = createReceipt({
  requirementId: "req_abc123",
  paymentId: "pay_xyz789",
  amountPaid: "50000",
  paidAt: new Date().toISOString(),
});

const signedReceipt = await signReceipt(receipt, serverKeyPair);
```

### 7. Retry with Proof

The client retries the original request with the payment proof:

```http
GET /api/report HTTP/1.1
Host: api.example.com
Accept: application/json
X-Payment-Proof: eyJ0eXBlIjoicHJvb2YiLC...
```

### 8. Proof Verification and Response

The server verifies the proof and serves the resource:

```typescript
import { verifyReceipt } from "@i402/core";

const isValid = await verifyReceipt(proof, serverPublicKey);

if (isValid && proof.status === "captured") {
  res.json({ data: "Premium report content" });
}
```

## Alternative Flows

### QR Code Flow (Web)

For web clients, a QR code can be displayed instead of a UPI intent:

```
┌────────┐          ┌────────┐          ┌────────────┐
│  Web   │          │ Server │          │ Mobile UPI │
│ Client │          │        │          │    App     │
└───┬────┘          └───┬────┘          └─────┬──────┘
    │                   │                     │
    │  GET /api/report  │                     │
    │──────────────────▶│                     │
    │                   │                     │
    │  402 + requirement│                     │
    │◀──────────────────│                     │
    │                   │                     │
    │  Display QR code  │                     │
    │  (UPI intent URI) │                     │
    │                   │                     │
    │                   │      Scan QR        │
    │                   │◀────────────────────│
    │                   │                     │
    │                   │    Complete payment │
    │                   │◀────────────────────│
    │                   │                     │
    │  Poll for status  │                     │
    │──────────────────▶│                     │
    │                   │                     │
    │  Payment complete │                     │
    │◀──────────────────│                     │
    │                   │                     │
```

### Redirect Flow (Payment Page)

Some providers offer hosted payment pages:

```
┌────────┐          ┌────────┐          ┌────────┐
│ Client │          │ Server │          │Provider│
└───┬────┘          └───┬────┘          └───┬────┘
    │                   │                   │
    │  GET /api/report  │                   │
    │──────────────────▶│                   │
    │                   │                   │
    │  402 + requirement│                   │
    │  (with paymentUrl)│                   │
    │◀──────────────────│                   │
    │                   │                   │
    │  Redirect to      │                   │
    │  paymentUrl       │                   │
    │──────────────────────────────────────▶│
    │                   │                   │
    │  Complete payment │                   │
    │  on hosted page   │                   │
    │                   │                   │
    │  Redirect back    │                   │
    │  with status      │                   │
    │◀──────────────────────────────────────│
    │                   │                   │
```

## Error Handling

### Expired Requirement

If the requirement has expired, request a fresh one:

```http
HTTP/1.1 402 Payment Required
Content-Type: application/problem+json

{
  "type": "https://i402.dev/errors/requirement-expired",
  "title": "Requirement Expired",
  "detail": "The payment requirement has expired",
  "status": 402
}
```

### Invalid Proof

If the proof is invalid or doesn't match:

```http
HTTP/1.1 402 Payment Required
Content-Type: application/problem+json

{
  "type": "https://i402.dev/errors/invalid-proof",
  "title": "Invalid Payment Proof",
  "detail": "The signature could not be verified",
  "status": 402
}
```

## Security Considerations

1. **Webhook verification** - Always verify provider signatures
2. **Idempotency** - Handle duplicate webhooks gracefully
3. **Timing** - Check `expiresAt` before accepting payments
4. **Amount validation** - Verify paid amount matches requirement
5. **Replay protection** - Track used receipt IDs

## Related Documentation

- [SPEC.md](../../SPEC.md) - Protocol specification
- [Keys and JWKS](../keys-and-jwks.md) - Cryptographic key management
- [Express Example](../../examples/express-basic/) - Working server implementation
