# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2025-12-08

[0.1.0]: https://github.com/originaryx/i402/releases/tag/v0.1.0

Initial public release of i402 — India rails profile for HTTP 402 and x402.

### Added

- **Protocol Specification** (SPEC.md)
  - Wire format for i402 payment requirements
  - Proof and receipt model with Ed25519 signatures
  - Provider adapter interface
  - Discovery document format
  - Error handling with RFC 7807

- **@i402/core** package
  - Type definitions for requirements, proofs, and receipts
  - Runtime validation without external dependencies
  - Ed25519 signing and verification via `@noble/ed25519`
  - JWK/JWKS export for key publishing
  - UUIDv7 generation
  - Idempotency key generation
  - RFC 7807 problem objects

- **@i402/node** package
  - Provider interface for payment aggregators
  - Razorpay provider adapter
  - Cashfree provider adapter
  - Mock provider for testing
  - Express middleware with proof parsing
  - Webhook handler with signature verification
  - In-memory replay cache

- **@i402/client** package
  - 402 response parser
  - Requirement selector with preferences
  - UPI intent builder
  - Amount formatting helpers
  - Agent helpers

- **Examples**
  - Express basic example with full payment flow

- **Documentation**
  - Protocol specification (SPEC.md)
  - Roadmap (ROADMAP.md)
  - Key management guide (docs/keys-and-jwks.md)
  - Payment flow diagrams (docs/flows/basic-flow.md)
  - Contributing guidelines
  - Security policy

### Security

- Webhook signature verification for all providers
- Replay prevention via idempotency keys
- Constant-time signature comparison
- Ed25519 for all cryptographic signatures
