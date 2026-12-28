import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { db, mfaFactorsTable } from "@workspace/db";
import { decrypt, encrypt } from "./encryption";

export { decrypt, encrypt };

export const recoveryCodeCount = 8;
export const mfaVerificationWindowMs = 30 * 60 * 1000;

export interface TotpSecret {
  secret: string;
  otpauthUrl: string;
}

export function generateTotpSecret(accountName: string, issuer = "Shopora"): TotpSecret {
  const secret = generateSecret({ length: 20 });
  const otpauthUrl = generateURI({ issuer, label: accountName, secret });
  return { secret, otpauthUrl };
}

export async function generateQrCode(otpauthUrl: string): Promise<string> {
  return QRCode.toDataURL(otpauthUrl);
}

export interface TotpVerificationResult {
  valid: boolean;
  timeStep?: number;
}

export function verifyTotpToken(
  encryptedSecret: string,
  token: string,
  lastTimeStep?: number | null,
): TotpVerificationResult {
  const secret = decrypt(encryptedSecret);
  const result = verifySync({
    secret,
    token,
    ...(lastTimeStep != null ? { afterTimeStep: lastTimeStep } : {}),
  }) as { valid: boolean; timeStep?: number };
  if (!result.valid) return { valid: false };
  return { valid: true, timeStep: result.timeStep };
}

export function generateRecoveryCodes(count = recoveryCodeCount): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(randomBytes(4).toString("hex"));
  }
  return codes;
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return argon2.hash(code, { type: argon2.argon2id, memoryCost: 65536, timeCost: 2, parallelism: 1 });
}

export async function verifyRecoveryCode(code: string, hash: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, code);
  } catch {
    return false;
  }
}

export async function getMfaFactor(userId: number) {
  const [factor] = await db
    .select()
    .from(mfaFactorsTable)
    .where(eq(mfaFactorsTable.userId, userId))
    .limit(1);
  return factor ?? undefined;
}

export async function consumeRecoveryCode(userId: number, code: string): Promise<boolean> {
  const factor = await getMfaFactor(userId);
  if (!factor || !factor.enabled) return false;
  let matchIndex = -1;
  for (let i = 0; i < factor.recoveryCodes.length; i++) {
    if (await argon2.verify(factor.recoveryCodes[i], code)) {
      matchIndex = i;
      break;
    }
  }
  if (matchIndex === -1) return false;
  const updated = factor.recoveryCodes.filter(
    (_: string, index: number) => index !== matchIndex,
  );
  await db
    .update(mfaFactorsTable)
    .set({ recoveryCodes: updated })
    .where(eq(mfaFactorsTable.id, factor.id));
  return true;
}

export async function recordTotpTimeStep(userId: number, timeStep: number): Promise<void> {
  await db
    .update(mfaFactorsTable)
    .set({ lastTotpTimeStep: timeStep })
    .where(eq(mfaFactorsTable.userId, userId));
}