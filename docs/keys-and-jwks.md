# Keys and JWKS in i402

This document explains how to generate, manage, and publish cryptographic keys for i402 signature verification.

## Overview

i402 uses Ed25519 signatures (EdDSA) for signing payment proofs and receipts. Keys are represented in JWK (JSON Web Key) format for interoperability.

**Key characteristics:**
- Algorithm: Ed25519 (EdDSA)
- Key type: OKP (Octet Key Pair)
- Curve: Ed25519
- Key size: 32 bytes (256 bits)

## Generating Keys for Development

### Using @i402/core

```typescript
import { generateKeyPair, exportJWK, exportJWKS } from "@i402/core";

// Generate a new key pair
const keyPair = await generateKeyPair("my-server-key-2024-01");

console.log("Key ID:", keyPair.kid);
console.log("Public key (bytes):", keyPair.publicKey.length); // 32
console.log("Private key (bytes):", keyPair.privateKey.length); // 32

// Export as JWK for publishing
const jwk = exportJWK(keyPair);
console.log("JWK:", JSON.stringify(jwk, null, 2));
// {
//   "kty": "OKP",
//   "crv": "Ed25519",
//   "kid": "my-server-key-2024-01",
//   "x": "base64url-encoded-public-key",
//   "use": "sig"
// }

// Export as JWKS (for .well-known/jwks.json)
const jwks = exportJWKS([keyPair]);
console.log("JWKS:", JSON.stringify(jwks, null, 2));
// {
//   "keys": [{ ... }]
// }
```

### Key ID Conventions

Key IDs (`kid`) should follow a predictable naming pattern for rotation:

```
i402-{environment}-{year}-{month}
```

Examples:
- `i402-prod-2024-01` - Production key for January 2024
- `i402-staging-2024-06` - Staging key for June 2024
- `i402-dev-local` - Local development key

## Storing Keys Securely

### Development

For development, you can store the private key in environment variables:

```typescript
import { importKeyPair, base64urlEncode, base64urlDecode } from "@i402/core";

// Export private key for storage
const privateKeyB64 = base64urlEncode(keyPair.privateKey);
// Store this in .env: I402_PRIVATE_KEY=...

// Import from environment
const privateKey = base64urlDecode(process.env.I402_PRIVATE_KEY!);
const keyPair = await importKeyPair(privateKey, "my-key-id");
```

### Production

For production deployments:

1. **Use a secrets manager** (AWS Secrets Manager, HashiCorp Vault, etc.)
2. **Never commit private keys** to version control
3. **Rotate keys regularly** (monthly recommended)
4. **Keep old public keys** in JWKS during rotation window

## Hosting .well-known/jwks.json

Clients verify signatures by fetching your public keys. Host them at a well-known URL.

### Express.js Example

```typescript
import express from "express";
import { generateKeyPair, exportJWKS, type I402KeyPair } from "@i402/core";

const app = express();

// Store key pairs (in production, load from secure storage)
let keyPairs: I402KeyPair[] = [];

async function initKeys() {
  // Current key
  const current = await generateKeyPair("i402-prod-2024-06");
  // Previous key (for rotation grace period)
  // const previous = await importKeyPair(oldPrivateKey, "i402-prod-2024-05");

  keyPairs = [current];
}

// Serve JWKS at well-known endpoint
app.get("/.well-known/jwks.json", (req, res) => {
  const jwks = exportJWKS(keyPairs);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "public, max-age=3600"); // Cache for 1 hour
  res.json(jwks);
});

// Also serve i402 discovery document
app.get("/.well-known/i402.json", (req, res) => {
  res.json({
    version: "i402/0.1",
    providers: ["razorpay", "cashfree"],
    schemes: ["i402:upi", "i402:inr"],
    callback: "https://api.example.com/i402/webhook",
    jwksUri: "https://api.example.com/.well-known/jwks.json"
  });
});

initKeys().then(() => {
  app.listen(3000);
});
```

### Response Format

Your `/.well-known/jwks.json` should return:

```json
{
  "keys": [
    {
      "kty": "OKP",
      "crv": "Ed25519",
      "kid": "i402-prod-2024-06",
      "x": "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo",
      "use": "sig"
    }
  ]
}
```

## Verifying Signatures

### Verifying a Receipt

```typescript
import {
  verifyReceipt,
  importPublicKeyFromJWK,
  isReceiptExpired,
  type I402Receipt,
  type I402JWK,
} from "@i402/core";

async function verifyPaymentReceipt(
  receipt: I402Receipt,
  jwksUrl: string
): Promise<boolean> {
  // Fetch JWKS
  const response = await fetch(jwksUrl);
  const jwks = await response.json();

  // Find matching key by kid (from receipt signature header)
  // In practice, parse the JWS header to get kid
  const jwk = jwks.keys[0] as I402JWK;
  const publicKey = importPublicKeyFromJWK(jwk);

  // Check expiration
  if (isReceiptExpired(receipt)) {
    console.log("Receipt has expired");
    return false;
  }

  // Verify signature
  const valid = await verifyReceipt(receipt, publicKey);
  return valid;
}
```

### Verifying a Proof

```typescript
import { verifyProof, importPublicKeyFromJWK, type I402PaymentProof } from "@i402/core";

async function verifyPaymentProof(
  proof: I402PaymentProof,
  publicKey: Uint8Array
): Promise<boolean> {
  return verifyProof(proof, publicKey);
}
```

## Key Rotation

### Rotation Strategy

1. Generate new key ~1 week before rotation
2. Add new key to JWKS (keep old key)
3. Start signing with new key
4. After grace period (e.g., 1 week), remove old key from JWKS

### Example Rotation Flow

```typescript
import { generateKeyPair, exportJWKS, type I402KeyPair } from "@i402/core";

class KeyManager {
  private keys: Map<string, I402KeyPair> = new Map();
  private currentKid: string = "";

  async rotate(newKid: string): Promise<void> {
    // Generate new key
    const newKey = await generateKeyPair(newKid);
    this.keys.set(newKid, newKey);
    this.currentKid = newKid;
  }

  removeOldKey(kid: string): void {
    if (kid !== this.currentKid) {
      this.keys.delete(kid);
    }
  }

  getCurrentKeyPair(): I402KeyPair {
    return this.keys.get(this.currentKid)!;
  }

  getJWKS() {
    return exportJWKS([...this.keys.values()]);
  }
}
```

## Security Considerations

1. **Private keys must never be exposed** - Only store in secure environments
2. **Use TLS everywhere** - JWKS endpoints must be HTTPS
3. **Implement key rotation** - Don't use the same key forever
4. **Cache JWKS appropriately** - Balance freshness vs. performance
5. **Validate kid in signatures** - Ensure the key ID matches a known key
6. **Handle key compromise** - Have a process to revoke and rotate keys quickly

## Testing

For testing, generate ephemeral keys:

```typescript
import { generateKeyPair, signProof, verifyProof, buildProofPayload } from "@i402/core";

describe("signature verification", () => {
  it("should verify a signed proof", async () => {
    const keyPair = await generateKeyPair("test-key");

    const payload = buildProofPayload({
      requirementId: "test-req-123",
      provider: "mock",
      providerPaymentId: "pay_123",
      status: "captured",
      amountPaid: "50000",
      paidAt: new Date().toISOString(),
      idempotencyKey: "test-idemp-123",
    });

    const signedProof = await signProof(payload, keyPair);
    const isValid = await verifyProof(signedProof, keyPair.publicKey);

    expect(isValid).toBe(true);
  });
});
```

## References

- [RFC 8037 - CFRG Elliptic Curve Diffie-Hellman (ECDH) and Signatures in JOSE](https://tools.ietf.org/html/rfc8037)
- [RFC 7517 - JSON Web Key (JWK)](https://tools.ietf.org/html/rfc7517)
- [RFC 7515 - JSON Web Signature (JWS)](https://tools.ietf.org/html/rfc7515)
- [@noble/ed25519](https://github.com/paulmillr/noble-ed25519) - The Ed25519 library used by i402
