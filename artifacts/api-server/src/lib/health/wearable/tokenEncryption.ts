/**
 * AES-256-GCM token encryption for OAuth access/refresh tokens.
 *
 * Tokens must never be stored as plaintext — an attacker with read-only DB
 * access would obtain live bearer credentials. AES-256-GCM provides
 * authenticated encryption, so tampering with the ciphertext is detectable.
 *
 * Key source: WEARABLE_TOKEN_KEY (64-char hex = 32 bytes).
 * In development a deterministic fallback is used with a loud warning.
 * In production the server refuses to start if the key is absent.
 *
 * Wire format: `<ivHex>:<tagHex>:<ciphertextHex>` (all hex, colon-delimited).
 */

import crypto from "node:crypto";
import { logger } from "../../logger";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;  // 96-bit IV recommended for GCM
const TAG_BYTES = 16; // 128-bit authentication tag

let _key: Buffer | null = null;

function getKey(): Buffer {
  if (_key) return _key;

  const raw = process.env.WEARABLE_TOKEN_KEY;
  if (raw && raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw)) {
    _key = Buffer.from(raw, "hex");
    return _key;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "WEARABLE_TOKEN_KEY is not set or invalid. " +
      "Set it to a 64-character hex string (32 random bytes) before deploying. " +
      "Example: openssl rand -hex 32"
    );
  }

  // Development only — deterministic derived key so tokens survive restarts.
  // This is NOT secure and must never reach production (guarded above).
  logger.warn("WEARABLE_TOKEN_KEY not set — using insecure dev fallback. Set the env var before deploying.");
  const devSecret = "foodloop-dev-wearable-token-key-do-not-use-in-production";
  _key = crypto.createHash("sha256").update(devSecret).digest();
  return _key;
}

export function encryptToken(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const ciphertextBuf = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), tag.toString("hex"), ciphertextBuf.toString("hex")].join(":");
}

export function decryptToken(encrypted: string): string {
  const parts = encrypted.split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted token format");
  const [ivHex, tagHex, ciphertextHex] = parts;
  const key = getKey();
  const iv = Buffer.from(ivHex!, "hex");
  const tag = Buffer.from(tagHex!, "hex");
  const ciphertext = Buffer.from(ciphertextHex!, "hex");
  if (tag.length !== TAG_BYTES) throw new Error("Invalid GCM auth tag length");
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
