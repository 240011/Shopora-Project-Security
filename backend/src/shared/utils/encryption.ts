import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const keyLength = 32;
const ivLength = 12;
const tagLength = 16;

function loadKey(): Buffer {
  const configured = process.env.MFA_ENCRYPTION_KEY;
  if (configured) {
    const decoded = Buffer.from(configured, "base64");
    if (decoded.length !== keyLength) {
      throw new Error("MFA_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
    }
    return decoded;
  }
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is required to derive MFA encryption key");
  }
  return scryptSync(sessionSecret, "shopora-mfa-enc", keyLength);
}

function encodePayload(iv: Buffer, ciphertext: Buffer, tag: Buffer): string {
  return Buffer.concat([iv, ciphertext, tag]).toString("base64");
}

function decodePayload(input: string): { iv: Buffer; ciphertext: Buffer; tag: Buffer } {
  const whole = Buffer.from(input, "base64");
  if (whole.length < ivLength + tagLength) {
    throw new Error("Invalid encrypted payload");
  }
  const iv = whole.subarray(0, ivLength);
  const tag = whole.subarray(whole.length - tagLength);
  const ciphertext = whole.subarray(ivLength, whole.length - tagLength);
  return { iv, ciphertext, tag };
}

export function encrypt(plaintext: string): string {
  const key = loadKey();
  const iv = randomBytes(ivLength);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("shopora-mfa", "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return encodePayload(iv, ciphertext, tag);
}

export function decrypt(ciphertext: string): string {
  const key = loadKey();
  const { iv, ciphertext: encrypted, tag } = decodePayload(ciphertext);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from("shopora-mfa", "utf8"));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}
