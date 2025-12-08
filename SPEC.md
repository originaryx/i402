# i402 Specification

**Version:** 0.1
**Status:** Draft
**Editors:** Originary Contributors
**Repository:** https://github.com/originaryx/i402

---

## Abstract

i402 is an open specification that defines an India payment profile for HTTP 402 responses, designed to be fully compatible with the x402 protocol. It enables servers to express payment requirements using Indian payment rails (UPI, INR gateways) within the standard x402 `accepts` array structure, allowing clients and agents to programmatically discover, select, and fulfill payment obligations through regulated Indian payment providers.

---

## 1. Introduction

### 1.1 Purpose

The HTTP 402 status code ("Payment Required") has long been reserved for future use. The x402 protocol defines a standard mechanism for servers to communicate payment requirements and for clients to fulfill them using cryptocurrency rails.

i402 extends this model to support India's domestic payment infrastructure. It defines:

- A wire format for expressing INR payment requirements within x402's `accepts` array
- A proof and receipt model for payment verification
- Provider adapter specifications for Indian payment aggregators
- Discovery mechanisms for merchant capabilities

### 1.2 Design Principles

1. **Protocol, not product**: i402 is a neutral, open specification with no vendor lock-in
2. **x402 compatible**: i402 requirements are first-class entries in x402's `accepts` array
3. **Regulatory alignment**: v0.1 is domestic INR only, through licensed payment providers
4. **Extensibility**: Future rails (CBDC, cross-border) can be added without breaking changes

### 1.3 Scope

This specification covers:

- Wire format for i402 payment requirements
- Proof and receipt data structures
- Provider adapter interface
- Discovery document format
- Error handling

Out of scope for v0.1:

- Foreign exchange or currency bridging
- Cross-border payments
- Custody of user funds
- Specific provider implementation details

---

## 2. Terminology

The key words "MUST", "MUST NOT", "REQUIRED", "SHALL", "SHALL NOT", "SHOULD", "SHOULD NOT", "RECOMMENDED", "MAY", and "OPTIONAL" in this document are to be interpreted as described in RFC 2119.

### 2.1 Definitions

**Payment Requirement**: A structured object describing what payment is needed to access a resource.

**Requirement Option**: One entry in the `accepts` array. A client MAY fulfill any single option to satisfy the payment requirement.

**Client**: An application, agent, or user that initiates requests and may need to fulfill payment requirements.

**Facilitator**: An intermediary that helps clients fulfill payment requirements, potentially aggregating or bridging payments.

**Provider**: A licensed payment aggregator (e.g., Razorpay, Cashfree) that processes actual payment transactions.

**Provider Adapter**: A software component that implements the Provider interface for a specific payment aggregator.

**Requirement Proof**: A signed attestation that a payment has been made for a specific requirement.

**Receipt**: A signed record binding a requirement to its proof, issued by the server or facilitator.

**Scheme**: The payment scheme identifier (e.g., `i402:upi`, `i402:inr`).

**Network**: The underlying payment network (e.g., `in.upi`, `in.inr`).

---

## 3. Design Overview

### 3.1 HTTP 402 Response Structure

When a server requires payment, it responds with HTTP status 402 and a JSON body containing an `accepts` array. This array lists all payment options the client may choose from.

i402 requirements appear as entries in this array alongside any x402-native options (e.g., USDC on Base). A client parses the array and selects any single option it can fulfill.

```
HTTP/1.1 402 Payment Required
Content-Type: application/json

{
  "x402Version": 1,
  "error": "Payment required",
  "accepts": [
    { "scheme": "x402:base", ... },
    { "scheme": "i402:upi", ... },
    { "scheme": "i402:inr", ... }
  ]
}
```

### 3.2 Payment Flow

1. Client requests a protected resource
2. Server responds with 402 and `accepts` array containing i402 options
3. Client selects an i402 option and initiates payment via the specified provider
4. Provider processes payment and sends webhook to server callback URL
5. Server generates a signed receipt
6. Client retries original request with `X-I402-PROOF` header containing the proof
7. Server verifies proof and serves the resource

### 3.3 Settlement

All i402 v0.1 payments settle through licensed Indian payment providers. The i402 protocol does not handle funds directly; it only defines the message formats and verification mechanisms.

---

## 4. Wire Format

### 4.1 I402 Requirement

An i402 requirement is a JSON object with the following fields:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `scheme` | string | REQUIRED | Payment scheme. MUST be one of: `i402:upi`, `i402:inr`, `i402:ercdc` |
| `network` | string | REQUIRED | Payment network. MUST be one of: `in.upi`, `in.inr`, `in.ercdc` |
| `id` | string | REQUIRED | Unique identifier. MUST be a UUIDv7 |
| `version` | string | REQUIRED | Protocol version. MUST be `i402/0.1` for this specification |
| `currency` | string | REQUIRED | Currency code. MUST be `INR` for v0.1 |
| `maxAmountRequired` | string | REQUIRED | Maximum amount in smallest currency unit (paise). String to avoid precision loss |
| `resource` | string | REQUIRED | The resource path or identifier being paid for |
| `description` | string | OPTIONAL | Human-readable description of what is being purchased |
| `payTo` | string | REQUIRED | Merchant identifier (provider-specific handle, not raw VPA) |
| `provider` | string | OPTIONAL | Preferred provider name (e.g., `razorpay`, `cashfree`) |
| `callback` | string | REQUIRED | HTTPS URL for payment webhooks |
| `maxTimeoutSeconds` | number | OPTIONAL | Maximum time to complete payment. Default: 300, Max: 600 |
| `metadata` | object | OPTIONAL | Additional context for the requirement |

### 4.2 Metadata Object

The `metadata` field MAY contain:

| Field | Type | Description |
|-------|------|-------------|
| `purpose` | string | Purpose code (e.g., `api_access`, `content`, `service`) |
| `jurisdiction` | string | Jurisdiction code. MUST be `in` for v0.1 |
| `auditHash` | string | Hash of audit-relevant data for compliance |

Additional fields MAY be included and SHOULD be ignored by clients that do not understand them.

### 4.3 Example Requirement

```json
{
  "scheme": "i402:upi",
  "network": "in.upi",
  "id": "019234ab-7def-7000-8000-000000000001",
  "version": "i402/0.1",
  "currency": "INR",
  "maxAmountRequired": "500000",
  "resource": "/api/report/quarterly",
  "description": "Quarterly analytics report generation",
  "payTo": "merchant_12345",
  "provider": "razorpay",
  "callback": "https://api.example.com/i402/webhook/rp-12345",
  "maxTimeoutSeconds": 300,
  "metadata": {
    "purpose": "api_access",
    "jurisdiction": "in"
  }
}
```

### 4.4 Full 402 Response Example

```json
{
  "x402Version": 1,
  "error": "Payment required",
  "accepts": [
    {
      "scheme": "i402:upi",
      "network": "in.upi",
      "id": "019234ab-7def-7000-8000-000000000001",
      "version": "i402/0.1",
      "currency": "INR",
      "maxAmountRequired": "500000",
      "resource": "/api/report/quarterly",
      "description": "Quarterly analytics report",
      "payTo": "merchant_12345",
      "provider": "razorpay",
      "callback": "https://api.example.com/i402/webhook/rp-12345",
      "maxTimeoutSeconds": 300,
      "metadata": {
        "purpose": "api_access",
        "jurisdiction": "in"
      }
    },
    {
      "scheme": "i402:inr",
      "network": "in.inr",
      "id": "019234ab-7def-7000-8000-000000000002",
      "version": "i402/0.1",
      "currency": "INR",
      "maxAmountRequired": "500000",
      "resource": "/api/report/quarterly",
      "description": "Quarterly analytics report",
      "payTo": "merchant_12345",
      "provider": "cashfree",
      "callback": "https://api.example.com/i402/webhook/cf-12345",
      "maxTimeoutSeconds": 300,
      "metadata": {
        "purpose": "api_access",
        "jurisdiction": "in"
      }
    }
  ]
}
```

### 4.5 Schemes and Networks

#### 4.5.1 Defined Schemes (v0.1)

| Scheme | Description | Status |
|--------|-------------|--------|
| `i402:upi` | UPI-based payments | Active |
| `i402:inr` | Generic INR payments (cards, netbanking, wallets) | Active |
| `i402:ercdc` | e-Rupee CBDC | Reserved for future |

#### 4.5.2 Defined Networks (v0.1)

| Network | Description | Status |
|---------|-------------|--------|
| `in.upi` | India UPI network | Active |
| `in.inr` | India domestic INR rails | Active |
| `in.ercdc` | India e-Rupee CBDC network | Reserved for future |

---

## 5. Proof and Receipt Model

### 5.1 I402 Payment Proof

A payment proof is a signed attestation that a payment has been made. It is generated by the server after receiving and verifying a payment webhook from the provider.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `requirementId` | string | REQUIRED | The `id` of the requirement this proof satisfies |
| `provider` | string | REQUIRED | Provider that processed the payment |
| `providerPaymentId` | string | REQUIRED | Provider's unique payment identifier |
| `status` | string | REQUIRED | Payment status: `authorized`, `captured`, or `failed` |
| `amountPaid` | string | REQUIRED | Amount paid in smallest currency unit (paise) |
| `currency` | string | REQUIRED | Currency code |
| `paidAt` | string | REQUIRED | ISO 8601 UTC timestamp of payment |
| `idempotencyKey` | string | REQUIRED | Idempotency key for this payment |
| `bridgedPaymentId` | string | OPTIONAL | ID of bridged payment (for future cross-border support) |
| `signature` | string | REQUIRED | Compact JWS signature |
| `signatureAlg` | string | REQUIRED | Signature algorithm. MUST be `EdDSA` |
| `metadata` | object | OPTIONAL | Additional payment details |

#### 5.1.1 Proof Metadata

| Field | Type | Description |
|-------|------|-------------|
| `method` | string | Payment method: `upi`, `card`, `netbanking`, `wallet` |
| `vpa` | string | UPI VPA (masked or partial) |
| `last4` | string | Last 4 digits of card |

### 5.2 Example Payment Proof

```json
{
  "requirementId": "019234ab-7def-7000-8000-000000000001",
  "provider": "razorpay",
  "providerPaymentId": "pay_L1234567890",
  "status": "captured",
  "amountPaid": "500000",
  "currency": "INR",
  "paidAt": "2024-01-15T10:30:00.000Z",
  "idempotencyKey": "a1b2c3d4e5f6",
  "signature": "eyJhbGciOiJFZERTQSJ9.eyJyZXF1aXJlbWVudElkIjoi...",
  "signatureAlg": "EdDSA",
  "metadata": {
    "method": "upi",
    "vpa": "user@upi"
  }
}
```

### 5.3 I402 Receipt

A receipt binds a requirement to its proof and is signed by the issuer (server or facilitator).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | REQUIRED | Unique receipt identifier (UUIDv7) |
| `requirement` | object | REQUIRED | The original I402Requirement |
| `proof` | object | REQUIRED | The I402PaymentProof |
| `issuedAt` | string | REQUIRED | ISO 8601 UTC timestamp |
| `expiresAt` | string | REQUIRED | ISO 8601 UTC timestamp. SHOULD be short (5 minutes) |
| `issuer` | string | REQUIRED | Issuer identifier (domain or key ID) |
| `signature` | string | REQUIRED | Compact JWS signature |
| `signatureAlg` | string | REQUIRED | Signature algorithm. MUST be `EdDSA` |

### 5.4 Example Receipt

```json
{
  "id": "019234ab-7def-7000-8000-000000000099",
  "requirement": { ... },
  "proof": { ... },
  "issuedAt": "2024-01-15T10:30:05.000Z",
  "expiresAt": "2024-01-15T10:35:05.000Z",
  "issuer": "api.example.com",
  "signature": "eyJhbGciOiJFZERTQSJ9.eyJpZCI6IjAxOTIzNGFiLTdk...",
  "signatureAlg": "EdDSA"
}
```

### 5.5 Proof Header

When retrying a request after payment, clients MUST include the proof in the `X-I402-PROOF` header. The value is the base64url-encoded JSON of the `I402PaymentProof` object.

```
GET /api/report/quarterly HTTP/1.1
Host: api.example.com
X-I402-PROOF: eyJyZXF1aXJlbWVudElkIjoiMDE5MjM0YWItN2RlZi...
```

### 5.6 Signature Format

All signatures use compact JWS format (RFC 7515) with the following structure:

```
BASE64URL(header) "." BASE64URL(payload) "." BASE64URL(signature)
```

The header MUST include:
- `alg`: MUST be `EdDSA`
- `kid`: OPTIONAL key identifier

The payload is the JSON-serialized object being signed (proof or receipt) without the `signature` and `signatureAlg` fields.

---

## 6. Provider Adapters

### 6.1 Provider Interface

A provider adapter MUST implement the following interface:

```
interface Provider {
  name: string

  createPayment(input: ProviderCreateInput): Promise<ProviderCreateOutput>
  handleWebhook(context: ProviderWebhookContext): Promise<I402PaymentProof | null>
}
```

#### 6.1.1 ProviderCreateInput

| Field | Type | Description |
|-------|------|-------------|
| `requirement` | I402Requirement | The payment requirement |
| `idempotencyKey` | string | Idempotency key for this payment attempt |

#### 6.1.2 ProviderCreateOutput

| Field | Type | Description |
|-------|------|-------------|
| `redirectUrl` | string | OPTIONAL. URL to redirect user for payment |
| `intentUri` | string | OPTIONAL. UPI intent URI for mobile deep linking |
| `raw` | unknown | OPTIONAL. Provider-specific response data |

#### 6.1.3 ProviderWebhookContext

| Field | Type | Description |
|-------|------|-------------|
| `rawBody` | string | Raw request body as string |
| `headers` | object | Request headers |

### 6.2 Webhook Signature Verification

Provider adapters MUST verify webhook signatures before processing. Each provider has its own signature scheme:

- **Razorpay**: HMAC-SHA256 in `X-Razorpay-Signature` header
- **Cashfree**: HMAC-SHA256 in `X-Cf-Signature` header

Adapters MUST reject webhooks with invalid signatures.

### 6.3 Shipped Adapters

i402 v0.1 reference implementations include:

| Provider | Status | Description |
|----------|--------|-------------|
| `razorpay` | Reference | Razorpay payment gateway |
| `cashfree` | Reference | Cashfree payment gateway |
| `mock` | Testing | Mock provider for testing |

Additional providers MAY be added by implementing the Provider interface.

---

## 7. Discovery

### 7.1 Well-Known Endpoint

Merchants MAY publish their i402 capabilities at `/.well-known/i402.json`.

### 7.2 Discovery Document Format

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `version` | string | REQUIRED | Protocol version (`i402/0.1`) |
| `providers` | array | REQUIRED | List of supported provider names |
| `schemes` | array | REQUIRED | List of supported scheme identifiers |
| `callback` | string | REQUIRED | Base URL for webhook callbacks |
| `publicKey` | string | OPTIONAL | Base64url-encoded Ed25519 public key for signature verification |

### 7.3 Example Discovery Document

```json
{
  "version": "i402/0.1",
  "providers": ["razorpay", "cashfree"],
  "schemes": ["i402:upi", "i402:inr"],
  "callback": "https://api.example.com/i402/webhook",
  "publicKey": "MCowBQYDK2VwAyEA..."
}
```

### 7.4 Discovery Flow

1. Client fetches `https://example.com/.well-known/i402.json`
2. Client caches the document (respect Cache-Control headers)
3. Client uses the document to understand merchant capabilities before making requests

---

## 8. Error Handling

### 8.1 Problem Details

All errors MUST be returned as RFC 7807 Problem Details objects with content type `application/problem+json`.

### 8.2 I402 Problem Object

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `type` | string | REQUIRED | Error type URI |
| `title` | string | REQUIRED | Human-readable error title |
| `status` | number | REQUIRED | HTTP status code |
| `detail` | string | REQUIRED | Human-readable error description |
| `instance` | string | OPTIONAL | URI identifying this specific error occurrence |
| `required-amount` | string | OPTIONAL | Required payment amount |
| `accepted-providers` | array | OPTIONAL | List of accepted provider names |
| `policy-sources` | array | OPTIONAL | URIs of relevant policies |

### 8.3 Canonical Error Types

| Type URI | Status | Title | Description |
|----------|--------|-------|-------------|
| `https://i402.org/errors/payment-required` | 402 | Payment Required | Resource requires payment |
| `https://i402.org/errors/invalid-proof` | 403 | Invalid Payment Proof | Proof signature is invalid or malformed |
| `https://i402.org/errors/expired-proof` | 403 | Expired Payment Proof | Proof receipt has expired |
| `https://i402.org/errors/expired-requirement` | 410 | Requirement Expired | Payment window has closed |
| `https://i402.org/errors/invalid-requirement` | 400 | Invalid Requirement | Requirement is malformed |
| `https://i402.org/errors/replay-detected` | 409 | Replay Detected | Idempotency key was already used |
| `https://i402.org/errors/provider-error` | 502 | Provider Error | Payment provider returned an error |

### 8.4 Example Error Response

```json
{
  "type": "https://i402.org/errors/invalid-proof",
  "title": "Invalid Payment Proof",
  "status": 403,
  "detail": "The provided payment proof has an invalid signature",
  "instance": "/api/report/quarterly"
}
```

---

## 9. Security Considerations

### 9.1 Transport Security

All i402 endpoints MUST use HTTPS. HTTP URLs MUST NOT be accepted for `callback` fields.

### 9.2 Webhook Verification

Servers MUST verify provider webhook signatures before processing. Unverified webhooks MUST be rejected with 401 Unauthorized.

### 9.3 Origin Binding

Requirements SHOULD include origin information in metadata to prevent requirement replay across different merchants.

### 9.4 Replay Prevention

- Each requirement has a unique `id` (UUIDv7)
- Servers MUST track used requirement IDs and reject duplicate payments
- Receipts have short `expiresAt` windows (recommended: 5 minutes)
- Idempotency keys prevent duplicate payment attempts

### 9.5 Timeout Handling

- Requirements have a `maxTimeoutSeconds` field
- Servers MUST reject payments received after timeout
- Default timeout is 300 seconds (5 minutes)
- Maximum timeout is 600 seconds (10 minutes)

### 9.6 Partial Failures

If a payment is captured but the original request cannot be fulfilled:

1. Server MUST issue a receipt
2. Server SHOULD initiate refund through provider
3. Server MUST return appropriate error with receipt attached

### 9.7 Key Management

- Signing keys SHOULD be rotated regularly
- Public keys SHOULD be published in discovery documents
- Key IDs (`kid`) SHOULD be included in JWS headers for key rotation support

### 9.8 Jurisdiction

i402 v0.1 is designed for domestic Indian P2M transactions only. Cross-border payments and foreign exchange are explicitly out of scope and require additional regulatory compliance.

---

## 10. Extensibility

### 10.1 Adding New Providers

New providers MAY be added by:

1. Implementing the Provider interface
2. Registering the provider name
3. Documenting provider-specific configuration

Existing clients SHOULD ignore unknown provider names.

### 10.2 Adding New Schemes

New schemes MAY be added by:

1. Defining the scheme identifier (e.g., `i402:newscheme`)
2. Defining the corresponding network identifier
3. Updating this specification

Clients SHOULD ignore unknown schemes when parsing the `accepts` array.

### 10.3 Metadata Extension

Additional metadata fields MAY be added. Clients SHOULD ignore unknown metadata fields.

### 10.4 Version Negotiation

The `version` field indicates the specification version. Clients SHOULD check version compatibility and MAY reject requirements with unsupported versions.

---

## 11. IANA Considerations

This specification does not require any IANA registrations. The `i402:` scheme prefix is used conventionally within the x402 ecosystem.

---

## 12. References

### 12.1 Normative References

- RFC 2119: Key words for use in RFCs
- RFC 7515: JSON Web Signature (JWS)
- RFC 7807: Problem Details for HTTP APIs
- RFC 9562: Universally Unique IDentifiers (UUIDs)

### 12.2 Informative References

- x402 Protocol Specification
- NPCI UPI Technical Specifications
- RBI Guidelines on Payment Aggregators

---

## Appendix A: JSON Schema

### A.1 I402Requirement Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://i402.org/schemas/requirement.json",
  "title": "I402Requirement",
  "type": "object",
  "required": ["scheme", "network", "id", "version", "currency", "maxAmountRequired", "resource", "payTo", "callback"],
  "properties": {
    "scheme": {
      "type": "string",
      "enum": ["i402:upi", "i402:inr", "i402:ercdc"]
    },
    "network": {
      "type": "string",
      "enum": ["in.upi", "in.inr", "in.ercdc"]
    },
    "id": {
      "type": "string",
      "format": "uuid"
    },
    "version": {
      "type": "string",
      "const": "i402/0.1"
    },
    "currency": {
      "type": "string",
      "const": "INR"
    },
    "maxAmountRequired": {
      "type": "string",
      "pattern": "^[0-9]+$"
    },
    "resource": {
      "type": "string"
    },
    "description": {
      "type": "string"
    },
    "payTo": {
      "type": "string"
    },
    "provider": {
      "type": "string"
    },
    "callback": {
      "type": "string",
      "format": "uri"
    },
    "maxTimeoutSeconds": {
      "type": "integer",
      "minimum": 1,
      "maximum": 600
    },
    "metadata": {
      "type": "object",
      "properties": {
        "purpose": { "type": "string" },
        "jurisdiction": { "type": "string", "const": "in" },
        "auditHash": { "type": "string" }
      },
      "additionalProperties": true
    }
  }
}
```

---

## Appendix B: Example Flows

### B.1 Basic Payment Flow

```
Client                          Server                         Provider
  |                               |                               |
  |  GET /api/report              |                               |
  |------------------------------>|                               |
  |                               |                               |
  |  402 Payment Required         |                               |
  |  { accepts: [i402 option] }   |                               |
  |<------------------------------|                               |
  |                               |                               |
  |  Create payment (via SDK)     |                               |
  |-------------------------------------------------------------->|
  |                               |                               |
  |  Payment link / UPI intent    |                               |
  |<--------------------------------------------------------------|
  |                               |                               |
  |  [User completes payment]     |                               |
  |                               |                               |
  |                               |  Webhook: payment.captured    |
  |                               |<------------------------------|
  |                               |                               |
  |                               |  Generate proof + receipt     |
  |                               |                               |
  |  GET /api/report              |                               |
  |  X-I402-PROOF: ...            |                               |
  |------------------------------>|                               |
  |                               |                               |
  |  200 OK + report data         |                               |
  |<------------------------------|                               |
```

### B.2 Agent Payment Flow

```
Agent                           Server                    Human Operator
  |                               |                               |
  |  GET /api/expensive-op        |                               |
  |------------------------------>|                               |
  |                               |                               |
  |  402 Payment Required         |                               |
  |<------------------------------|                               |
  |                               |                               |
  |  Parse i402 options           |                               |
  |  Select best option           |                               |
  |                               |                               |
  |  "Payment required: INR 5000" |                               |
  |  "Pay via: [UPI link]"        |                               |
  |-------------------------------------------------------------->|
  |                               |                               |
  |                               |          [Human pays via UPI] |
  |                               |                               |
  |  [Webhook received, proof generated]                          |
  |                               |                               |
  |  Retry with proof             |                               |
  |------------------------------>|                               |
  |                               |                               |
  |  200 OK + result              |                               |
  |<------------------------------|                               |
```

---

## Appendix C: Code Alignment Notes

This section documents intentional deviations and clarifications between this specification and the reference TypeScript implementation in `@i402/core`, `@i402/node`, and `@i402/client`.

### C.1 Discovery Document

The `I402Discovery` type includes both `callback` and `callbackBase` fields for flexibility:
- `callback`: Legacy field matching this specification
- `callbackBase`: Alias for building webhook URLs programmatically

Implementations SHOULD accept either field.

### C.2 Receipt Proof Embedding

The `I402Receipt.proof` field contains an `I402PaymentProofPayload` (without `signature` and `signatureAlg`) rather than a full `I402PaymentProof`. This avoids signature nesting and simplifies verification. The receipt signature covers the entire receipt including the embedded proof payload.

### C.3 Error Type Naming

The implementation uses `replay-detected` rather than `idempotency-conflict` to more precisely describe webhook replay prevention. Both refer to the same scenario: an idempotency key being reused.

### C.4 JWK/JWKS Support

The implementation provides full JWKS support via:
- `I402JWK`: Single Ed25519 public key in JWK format (OKP curve)
- `I402JWKS`: Key set containing multiple JWKs
- `jwksUri` field in discovery document for key rotation

Servers SHOULD publish keys at `/.well-known/jwks.json` for signature verification.

### C.5 Type Strictness

All TypeScript types use `readonly` modifiers to prevent accidental mutation. JSON serialization/deserialization handles this transparently.

---

## Appendix D: Changelog

### Version 0.1 (Draft)

- Initial specification
- Defined i402 requirement format
- Defined proof and receipt model
- Defined provider adapter interface
- Defined discovery document format
- Defined error handling with RFC 7807
