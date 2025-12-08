import { describe, it, expect } from "vitest";
import {
  base64urlEncode,
  base64urlDecode,
  sha256,
  sha256Hex,
  generateKeyPair,
  exportJWK,
  exportJWKS,
  importPublicKeyFromJWK,
  signCompactJWS,
  verifyCompactJWS,
  parseJWSPayloadUnsafe,
  parseJWSHeaderUnsafe,
} from "../src/index.js";

describe("crypto/hash", () => {
  describe("base64urlEncode/Decode", () => {
    it("should encode and decode Uint8Array", () => {
      const data = new Uint8Array([1, 2, 3, 4, 5]);
      const encoded = base64urlEncode(data);
      const decoded = base64urlDecode(encoded);

      expect(decoded).toEqual(data);
    });

    it("should encode and decode string", () => {
      const str = "Hello, World!";
      const encoded = base64urlEncode(str);
      const decoded = new TextDecoder().decode(base64urlDecode(encoded));

      expect(decoded).toBe(str);
    });

    it("should produce URL-safe output", () => {
      // Data that would produce + and / in standard base64
      const data = new Uint8Array([255, 254, 253, 252]);
      const encoded = base64urlEncode(data);

      expect(encoded).not.toContain("+");
      expect(encoded).not.toContain("/");
      expect(encoded).not.toContain("=");
    });
  });

  describe("sha256", () => {
    it("should hash string", async () => {
      const hash = await sha256("test");
      expect(hash).toBeInstanceOf(Uint8Array);
      expect(hash.length).toBe(32);
    });

    it("should produce consistent hashes", async () => {
      const hash1 = await sha256("test");
      const hash2 = await sha256("test");
      expect(hash1).toEqual(hash2);
    });

    it("should produce different hashes for different input", async () => {
      const hash1 = await sha256("test1");
      const hash2 = await sha256("test2");
      expect(hash1).not.toEqual(hash2);
    });
  });

  describe("sha256Hex", () => {
    it("should return hex string", async () => {
      const hex = await sha256Hex("test");
      expect(hex).toMatch(/^[0-9a-f]{64}$/);
    });

    it("should match known hash", async () => {
      // SHA-256 of "test" is well-known
      const hex = await sha256Hex("test");
      expect(hex).toBe("9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08");
    });
  });
});

describe("crypto/keys", () => {
  describe("generateKeyPair", () => {
    it("should generate a key pair", async () => {
      const keyPair = await generateKeyPair();

      expect(keyPair.privateKey).toBeInstanceOf(Uint8Array);
      expect(keyPair.publicKey).toBeInstanceOf(Uint8Array);
      expect(keyPair.privateKey.length).toBe(32);
      expect(keyPair.publicKey.length).toBe(32);
      expect(keyPair.kid).toBeDefined();
    });

    it("should use provided kid", async () => {
      const keyPair = await generateKeyPair("my-key-id");
      expect(keyPair.kid).toBe("my-key-id");
    });

    it("should generate unique keys", async () => {
      const kp1 = await generateKeyPair();
      const kp2 = await generateKeyPair();

      expect(kp1.privateKey).not.toEqual(kp2.privateKey);
      expect(kp1.publicKey).not.toEqual(kp2.publicKey);
    });
  });

  describe("exportJWK", () => {
    it("should export public key as JWK", async () => {
      const keyPair = await generateKeyPair("test-kid");
      const jwk = exportJWK(keyPair);

      expect(jwk.kty).toBe("OKP");
      expect(jwk.crv).toBe("Ed25519");
      expect(jwk.kid).toBe("test-kid");
      expect(jwk.x).toBeDefined();
      expect(jwk.use).toBe("sig");
    });
  });

  describe("exportJWKS", () => {
    it("should export multiple keys as JWKS", async () => {
      const kp1 = await generateKeyPair("key-1");
      const kp2 = await generateKeyPair("key-2");

      const jwks = exportJWKS([kp1, kp2]);

      expect(jwks.keys).toHaveLength(2);
      expect(jwks.keys[0].kid).toBe("key-1");
      expect(jwks.keys[1].kid).toBe("key-2");
    });
  });

  describe("importPublicKeyFromJWK", () => {
    it("should import public key from JWK", async () => {
      const keyPair = await generateKeyPair();
      const jwk = exportJWK(keyPair);
      const imported = importPublicKeyFromJWK(jwk);

      expect(imported).toEqual(keyPair.publicKey);
    });

    it("should throw for invalid JWK", () => {
      expect(() =>
        importPublicKeyFromJWK({
          kty: "RSA",
          crv: "Ed25519",
          kid: "test",
          x: "test",
          use: "sig",
        } as any)
      ).toThrow();
    });
  });
});

describe("crypto/jws", () => {
  describe("end-to-end signing with JWK verification", () => {
    it("should sign and verify a proof using JWK-imported key", async () => {
      // Generate key pair
      const keyPair = await generateKeyPair("e2e-test-key");

      // Export to JWK
      const jwk = exportJWK(keyPair);
      expect(jwk.kty).toBe("OKP");
      expect(jwk.crv).toBe("Ed25519");
      expect(jwk.kid).toBe("e2e-test-key");

      // Import public key from JWK (simulating client-side verification)
      const importedPublicKey = importPublicKeyFromJWK(jwk);
      expect(importedPublicKey).toEqual(keyPair.publicKey);

      // Sign a proof payload
      const proofPayload = {
        requirementId: "019234ab-7def-7000-8000-000000000001",
        provider: "razorpay",
        providerPaymentId: "pay_test123",
        status: "captured",
        amountPaid: "50000",
        currency: "INR",
        paidAt: "2024-01-15T10:30:00.000Z",
        idempotencyKey: "test-idemp-key",
      };

      const jws = await signCompactJWS(proofPayload, keyPair.privateKey, {
        kid: keyPair.kid,
        typ: "i402-proof+jwt",
      });

      // Verify using imported public key
      const result = await verifyCompactJWS(jws, importedPublicKey);
      expect(result.valid).toBe(true);
      expect(result.payload).toEqual(proofPayload);
      expect(result.header?.kid).toBe("e2e-test-key");
      expect(result.header?.typ).toBe("i402-proof+jwt");
    });

    it("should sign and verify a receipt using JWKS", async () => {
      // Generate multiple key pairs (simulating key rotation)
      const oldKey = await generateKeyPair("i402-2024-05");
      const currentKey = await generateKeyPair("i402-2024-06");

      // Export as JWKS
      const jwks = exportJWKS([oldKey, currentKey]);
      expect(jwks.keys).toHaveLength(2);

      // Create a receipt payload
      const receiptPayload = {
        id: "019234ab-7def-7000-8000-000000000099",
        requirement: {
          scheme: "i402:upi",
          network: "in.upi",
          id: "019234ab-7def-7000-8000-000000000001",
          version: "i402/0.1",
          currency: "INR",
          maxAmountRequired: "50000",
          resource: "/api/report",
          payTo: "merchant_123",
          callback: "https://api.example.com/webhook",
        },
        proof: {
          requirementId: "019234ab-7def-7000-8000-000000000001",
          provider: "razorpay",
          providerPaymentId: "pay_test123",
          status: "captured",
          amountPaid: "50000",
          currency: "INR",
          paidAt: "2024-01-15T10:30:00.000Z",
          idempotencyKey: "test-idemp-key",
        },
        issuedAt: "2024-01-15T10:30:05.000Z",
        expiresAt: "2024-01-15T10:35:05.000Z",
        issuer: "api.example.com",
      };

      // Sign with current key
      const jws = await signCompactJWS(receiptPayload, currentKey.privateKey, {
        kid: currentKey.kid,
        typ: "i402-receipt+jwt",
      });

      // Parse header to find kid
      const header = parseJWSHeaderUnsafe(jws);
      expect(header?.kid).toBe("i402-2024-06");

      // Find matching key in JWKS
      const matchingJwk = jwks.keys.find((k) => k.kid === header?.kid);
      expect(matchingJwk).toBeDefined();

      // Import and verify
      const publicKey = importPublicKeyFromJWK(matchingJwk!);
      const result = await verifyCompactJWS(jws, publicKey);

      expect(result.valid).toBe(true);
      expect(result.payload?.id).toBe(receiptPayload.id);
      expect(result.payload?.issuer).toBe("api.example.com");
    });

    it("should fail verification with wrong key from JWKS", async () => {
      const signingKey = await generateKeyPair("signing-key");
      const wrongKey = await generateKeyPair("wrong-key");

      const payload = { test: "data" };
      const jws = await signCompactJWS(payload, signingKey.privateKey, {
        kid: signingKey.kid,
      });

      // Try to verify with wrong key
      const wrongPublicKey = importPublicKeyFromJWK(exportJWK(wrongKey));
      const result = await verifyCompactJWS(jws, wrongPublicKey);

      expect(result.valid).toBe(false);
    });
  });

  describe("signCompactJWS", () => {
    it("should create a compact JWS", async () => {
      const keyPair = await generateKeyPair();
      const payload = { foo: "bar", num: 123 };

      const jws = await signCompactJWS(payload, keyPair.privateKey);

      expect(jws.split(".")).toHaveLength(3);
    });

    it("should include kid and typ in header", async () => {
      const keyPair = await generateKeyPair("test-kid");
      const payload = { foo: "bar" };

      const jws = await signCompactJWS(payload, keyPair.privateKey, {
        kid: keyPair.kid,
        typ: "test+jwt",
      });

      const header = parseJWSHeaderUnsafe(jws);
      expect(header?.kid).toBe("test-kid");
      expect(header?.typ).toBe("test+jwt");
      expect(header?.alg).toBe("EdDSA");
    });
  });

  describe("verifyCompactJWS", () => {
    it("should verify a valid JWS", async () => {
      const keyPair = await generateKeyPair();
      const payload = { foo: "bar" };

      const jws = await signCompactJWS(payload, keyPair.privateKey);
      const result = await verifyCompactJWS(jws, keyPair.publicKey);

      expect(result.valid).toBe(true);
      expect(result.payload).toEqual(payload);
      expect(result.header?.alg).toBe("EdDSA");
    });

    it("should fail for wrong public key", async () => {
      const keyPair = await generateKeyPair();
      const wrongKeyPair = await generateKeyPair();
      const payload = { foo: "bar" };

      const jws = await signCompactJWS(payload, keyPair.privateKey);
      const result = await verifyCompactJWS(jws, wrongKeyPair.publicKey);

      expect(result.valid).toBe(false);
    });

    it("should fail for malformed JWS", async () => {
      const keyPair = await generateKeyPair();

      const result = await verifyCompactJWS("not.a.jws", keyPair.publicKey);
      expect(result.valid).toBe(false);

      const result2 = await verifyCompactJWS("invalid", keyPair.publicKey);
      expect(result2.valid).toBe(false);
    });
  });

  describe("parseJWSPayloadUnsafe", () => {
    it("should extract payload without verification", async () => {
      const keyPair = await generateKeyPair();
      const payload = { message: "test", number: 42 };

      const jws = await signCompactJWS(payload, keyPair.privateKey);
      const parsed = parseJWSPayloadUnsafe(jws);

      expect(parsed).toEqual(payload);
    });

    it("should return null for invalid JWS", () => {
      expect(parseJWSPayloadUnsafe("invalid")).toBeNull();
      expect(parseJWSPayloadUnsafe("a.b")).toBeNull();
    });
  });
});
