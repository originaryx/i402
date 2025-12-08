import * as ed from "@noble/ed25519";
import { base64urlEncode, base64urlDecode } from "./hash.js";

/**
 * JWS Header for i402 signatures
 */
export interface JWSHeader {
  alg: "EdDSA";
  typ?: string;
  kid?: string;
}

/**
 * Result of JWS verification
 */
export interface JWSVerifyResult {
  valid: boolean;
  payload?: Record<string, unknown>;
  header?: JWSHeader;
}

/**
 * Sign a payload and return a compact JWS
 */
export async function signCompactJWS(
  payload: Record<string, unknown>,
  privateKey: Uint8Array,
  options?: {
    kid?: string;
    typ?: string;
  }
): Promise<string> {
  const header: JWSHeader = {
    alg: "EdDSA",
    ...(options?.typ && { typ: options.typ }),
    ...(options?.kid && { kid: options.kid }),
  };

  const encodedHeader = base64urlEncode(JSON.stringify(header));
  const encodedPayload = base64urlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signature = await ed.signAsync(
    new TextEncoder().encode(signingInput),
    privateKey
  );

  return `${signingInput}.${base64urlEncode(signature)}`;
}

/**
 * Verify a compact JWS and return the payload if valid
 */
export async function verifyCompactJWS(
  jws: string,
  publicKey: Uint8Array
): Promise<JWSVerifyResult> {
  const parts = jws.split(".");
  if (parts.length !== 3) {
    return { valid: false };
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  try {
    const signature = base64urlDecode(encodedSignature);
    const valid = await ed.verifyAsync(
      signature,
      new TextEncoder().encode(signingInput),
      publicKey
    );

    if (!valid) {
      return { valid: false };
    }

    const headerJson = new TextDecoder().decode(base64urlDecode(encodedHeader));
    const payloadJson = new TextDecoder().decode(base64urlDecode(encodedPayload));

    const header = JSON.parse(headerJson) as JWSHeader;
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;

    return { valid: true, payload, header };
  } catch {
    return { valid: false };
  }
}

/**
 * Extract the payload from a JWS without verification
 * WARNING: This does not verify the signature - use only for inspection
 */
export function parseJWSPayloadUnsafe(jws: string): Record<string, unknown> | null {
  const parts = jws.split(".");
  if (parts.length !== 3) {
    return null;
  }

  try {
    const payloadJson = new TextDecoder().decode(base64urlDecode(parts[1]));
    return JSON.parse(payloadJson) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Extract the header from a JWS without verification
 */
export function parseJWSHeaderUnsafe(jws: string): JWSHeader | null {
  const parts = jws.split(".");
  if (parts.length !== 3) {
    return null;
  }

  try {
    const headerJson = new TextDecoder().decode(base64urlDecode(parts[0]));
    return JSON.parse(headerJson) as JWSHeader;
  } catch {
    return null;
  }
}
