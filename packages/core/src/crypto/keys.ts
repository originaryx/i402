import * as ed from "@noble/ed25519";
import type { I402KeyPair, I402JWK, I402JWKS } from "../types.js";
import { base64urlEncode, base64urlDecode } from "./hash.js";

// Configure noble/ed25519 to use native crypto
ed.etc.sha512Sync = undefined;
ed.etc.sha512Async = async (message: Uint8Array): Promise<Uint8Array> => {
  const hashBuffer = await crypto.subtle.digest("SHA-512", message);
  return new Uint8Array(hashBuffer);
};

/**
 * Generate a new Ed25519 key pair
 */
export async function generateKeyPair(kid?: string): Promise<I402KeyPair> {
  const privateKey = ed.utils.randomPrivateKey();
  const publicKey = await ed.getPublicKeyAsync(privateKey);

  return {
    privateKey,
    publicKey,
    kid: kid ?? `i402-${new Date().toISOString().slice(0, 7)}`,
  };
}

/**
 * Export a key pair's public key as JWK
 */
export function exportJWK(keyPair: I402KeyPair): I402JWK {
  return {
    kty: "OKP",
    crv: "Ed25519",
    kid: keyPair.kid,
    x: base64urlEncode(keyPair.publicKey),
    use: "sig",
  };
}

/**
 * Export public key from a key pair to JWKS format
 */
export function exportJWKS(keyPairs: I402KeyPair[]): I402JWKS {
  return {
    keys: keyPairs.map(exportJWK),
  };
}

/**
 * Import a public key from JWK format
 */
export function importPublicKeyFromJWK(jwk: I402JWK): Uint8Array {
  if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519") {
    throw new Error("Invalid JWK: expected Ed25519 key");
  }
  return base64urlDecode(jwk.x);
}

/**
 * Import a key pair from raw bytes
 */
export async function importKeyPair(
  privateKey: Uint8Array,
  kid?: string
): Promise<I402KeyPair> {
  const publicKey = await ed.getPublicKeyAsync(privateKey);
  return {
    privateKey,
    publicKey,
    kid: kid ?? `i402-${new Date().toISOString().slice(0, 7)}`,
  };
}
