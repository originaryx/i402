# i402 Roadmap

This document outlines the development roadmap for i402. It is updated as milestones are achieved and priorities evolve.

## v0.1 - Foundation

**Status**: Complete ✓

Core protocol and reference implementation.

- [x] **Specification** - Complete i402 protocol spec (SPEC.md)
- [x] **Core library** - Types, validation, crypto primitives (@i402/core)
- [x] **Node.js server** - Middleware and provider adapters (@i402/node)
- [x] **Client library** - Parsing and resolution (@i402/client)
- [x] **Provider adapters** - Razorpay, Cashfree, Mock
- [x] **Webhook handling** - Idempotency and replay protection
- [x] **Signed receipts** - Ed25519 payment proofs
- [x] **Examples** - Express

---

## v0.2 - x402 Alignment (Current)

**Status**: Experimental

x402 v2 header interoperability and ecosystem fit.

### x402 v2 Interop

- [x] **Header-based challenge** - `Payment-Required` header in 402 responses
- [x] **Header-based proof** - `Payment-Response` + `Payment-Signature` headers
- [x] **Dual-stack parsing** - Header-first with body fallback
- [x] **Dual emission** - Both headers and JSON body for compatibility
- [x] **Legacy support** - `X-I402-PROOF` header still accepted

### Facilitator Package

- [x] **@i402/facilitator** - x402-compatible verify/settle lifecycle
- [x] **Storage abstraction** - Pluggable receipt and settlement storage
- [x] **Key management** - Simple key pair provider interface

### Documentation

- [x] **x402 interop guide** - docs/x402-v2-interop.md
- [x] **Compatibility matrix** - README updated with support table

### Remaining for v0.2

- [ ] End-to-end integration tests with mock provider
- [ ] Facilitator demo example
- [ ] Improve error messages and debugging experience

---

## v0.3 - Developer Experience

**Focus**: Make i402 easy to adopt

### Framework Integrations

- [ ] **Next.js App Router** - Route handler example using i402
- [ ] **Hono** - Lightweight edge-compatible middleware
- [ ] **Fastify** - Plugin with schema validation

### AI Agent Support

- [ ] **LangChain agent** - Minimal agent example reacting to HTTP 402 with i402 requirements
- [ ] **Vercel AI SDK** - Payment-aware fetch tool
- [ ] **OpenAI function calling** - Schema definitions

### Client Features

- [ ] **Browser SDK** - QR code generation, payment UI
- [ ] **React components** - Payment button, status display
- [ ] **Mobile deep links** - iOS/Android UPI intent handling

---

## v0.4 - Production Hardening

**Focus**: Ready for production workloads

### Observability

- [ ] **OpenTelemetry** - Traces and metrics
- [ ] **Structured logging** - JSON logs with correlation IDs
- [ ] **Health checks** - Readiness and liveness probes

### Security

- [ ] **Key rotation** - Automated JWKS rotation
- [ ] **Audit logging** - Payment event trail
- [ ] **Rate limiting** - Built-in protection

### Additional Providers

- [ ] **Additional PSPs** - Explore adapters for Paytm, PhonePe, and other Indian providers
- [ ] **Bank-direct APIs** - Explore adapters where publicly available and appropriate

---

## Future Considerations

These items are on the horizon but not yet prioritized:

### Protocol Extensions

- **Subscriptions** - Recurring payment support (e-mandate)
- **Refunds** - Standardized refund flow
- **Split payments** - Multi-party settlements
- **Escrow** - Held payments with release conditions

### Payment Rails

- **e-Rupee (CBDC)** - When RBI retail CBDC APIs are available and stable
- **Cross-border** - Via licensed partners where regulations permit
- **NACH** - Bank account debits for subscriptions

### Ecosystem

- **Provider certification** - Compliance testing suite
- **Reference frontend** - Complete payment UI example
- **Documentation site** - Dedicated docs with interactive examples

---

## Non-Goals

Things i402 intentionally does not do:

- **Custody** - We never hold user funds
- **Foreign exchange** - No cross-currency conversion
- **Unlicensed operations** - Always through RBI-licensed entities
- **Proprietary lock-in** - Protocol is open and provider-neutral

---

## Contributing

Want to help accelerate the roadmap? See [CONTRIBUTING.md](CONTRIBUTING.md) for how to get involved.

Specific areas where contributions are welcome:

- Provider adapter implementations
- Framework integrations
- Documentation and examples
- Testing and bug reports

---

## Changelog

Major milestones:

| Version | Date | Highlights |
|---------|------|------------|
| v0.2.0 | 2025-12-14 | x402 v2 header interop, facilitator package |
| v0.1.0 | 2025-12-08 | Initial release with core protocol |

---

*This roadmap reflects current plans and may change based on community feedback and ecosystem developments.*
