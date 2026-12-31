import argon2 from "argon2";
import { randomBytes, createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db, refreshTokensTable, usersTable } from "@workspace/db";
import {
  accessTokenMaxAgeMs,
  preAuthTokenMaxAgeMs,
  refreshTokenMaxAgeMs,
  signAccessToken,
  signPreAuthToken,
  signRefreshToken,
  verifyAccessToken,
  verifyPreAuthToken,
  verifyRefreshToken,
} from "./jwt";
import { logger } from "../../config/logger";

export type ShoporaRole = "customer" | "admin";

export type ShoporaPrincipal = {
  id: number;
  role: ShoporaRole;
  mfaVerified: boolean;
};

declare global {
  namespace Express {
    interface Request {
      shoporaUser?: ShoporaPrincipal;
    }
  }
}

export const accessCookieName = "shopora_access";
export const refreshCookieName = "shopora_refresh";
export const preAuthCookieName = "shopora_preauth";

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function baseCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax" as const,
    path: "/",
  } as const;
}

function clearCookie(response: Response, name: string): void {
  const secure = isProduction();
  const variants: Record<string, unknown>[] = [
    { path: "/", sameSite: "lax", secure },
    { path: "/" },
  ];
  for (const variant of variants) {
    response.clearCookie(name, variant);
  }
  response.cookie(name, "", {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: 0,
    expires: new Date(0),
  });
}

export function setAuthCookies(
  response: Response,
  accessToken: string,
  refreshToken: string,
): void {
  const base = baseCookieOptions();
  response.cookie(accessCookieName, accessToken, {
    ...base,
    maxAge: accessTokenMaxAgeMs,
  });
  response.cookie(refreshCookieName, refreshToken, {
    ...base,
    maxAge: refreshTokenMaxAgeMs,
  });
}

export function setPreAuthCookie(response: Response, token: string): void {
  response.cookie(preAuthCookieName, token, {
    ...baseCookieOptions(),
    maxAge: preAuthTokenMaxAgeMs,
  });
}

export function clearPreAuthCookie(response: Response): void {
  clearCookie(response, preAuthCookieName);
}

export function clearAccessAndRefreshCookies(response: Response): void {
  clearCookie(response, accessCookieName);
  clearCookie(response, refreshCookieName);
}

export function clearAuthCookies(response: Response): void {
  clearCookie(response, accessCookieName);
  clearCookie(response, refreshCookieName);
  clearCookie(response, preAuthCookieName);
  clearCookie(response, "shopora_session");
  response.clearCookie("shopora_csrf", { path: "/", sameSite: "lax", secure: isProduction() });
  response.clearCookie("shopora_csrf", { path: "/" });
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}

export function validatePasswordPolicy(
  password: string,
  options: { email?: string; name?: string } = {},
): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (password.length > 128) {
    return "Password must not exceed 128 characters.";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must contain at least one lowercase letter.";
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must contain at least one uppercase letter.";
  }
  if (!/[0-9]/.test(password)) {
    return "Password must contain at least one digit.";
  }
  const email = options.email?.toLowerCase();
  const name = options.name?.toLowerCase();
  const lower = password.toLowerCase();
  if (email && lower.includes(email)) {
    return "Password must not contain your email address.";
  }
  if (name && name.length >= 3 && lower.includes(name)) {
    return "Password must not contain your name.";
  }
  return null;
}

async function loadUserById(userId: number) {
  const [user] = await db
    .select({
      id: usersTable.id,
      role: usersTable.role,
      sessionVersion: usersTable.sessionVersion,
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return user;
}

function isValidRole(role: string): role is ShoporaRole {
  return role === "customer" || role === "admin";
}

export async function requireAuth(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const token = request.cookies[accessCookieName];
  if (!token) {
    response.status(401).json({ error: "Sign in to continue." });
    return;
  }

  const payload = await verifyAccessToken(token);
  if (!payload) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }

  const user = await loadUserById(payload.sub);
  if (!user || !isValidRole(user.role)) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }

  if (payload.sv !== user.sessionVersion || payload.role !== user.role) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }

  request.shoporaUser = {
    id: user.id,
    role: user.role,
    mfaVerified: false,
  };
  next();
}

export async function requireMfaLogin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const token = request.cookies[preAuthCookieName];
  if (!token) {
    response.status(401).json({ error: "MFA verification is required." });
    return;
  }

  const payload = await verifyPreAuthToken(token);
  if (!payload || payload.purpose !== "mfa") {
    response.status(401).json({ error: "MFA verification is required." });
    return;
  }

  const user = await loadUserById(payload.sub);
  if (!user || !isValidRole(user.role)) {
    response.status(401).json({ error: "MFA verification is required." });
    return;
  }

  request.shoporaUser = {
    id: user.id,
    role: user.role,
    mfaVerified: false,
  };
  next();
}

export async function requireMfaSetup(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const userId = request.shoporaUser?.id;
  if (typeof userId !== "number") {
    response.status(401).json({ error: "MFA setup session is required." });
    return;
  }

  const token = request.cookies[preAuthCookieName];
  if (!token) {
    response.status(401).json({ error: "MFA setup session is required." });
    return;
  }

  const payload = await verifyPreAuthToken(token);
  if (!payload || payload.purpose !== "mfa-setup" || payload.sub !== userId) {
    response.status(401).json({ error: "MFA setup session is required." });
    return;
  }

  next();
}

export function requireAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (request.shoporaUser?.role !== "admin") {
    response.status(403).json({ error: "Administrator access is required." });
    return;
  }
  next();
}

export function publicUser(user: {
  id: number;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  createdAt: Date;
  mfaEnabled?: boolean;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "admin" ? "admin" : "customer",
    phone: user.phone,
    createdAt: user.createdAt,
    mfaEnabled: Boolean(user.mfaEnabled),
  } as const;
}

const sensitiveAuditFields = new Set([
  "email",
  "phone",
  "password",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "resetToken",
  "secret",
  "authorization",
  "cookie",
]);

export function auditLog(
  request: Request | undefined,
  event: string,
  details: Record<string, unknown> = {},
): void {
  const safeDetails = Object.fromEntries(
    Object.entries(details).filter(
      ([key]) => !sensitiveAuditFields.has(key),
    ),
  );

  const base: Record<string, unknown> = {
    ...safeDetails,
    event,
  };

  if (request) {
    base.ip = request.ip;
    base.userId = request.shoporaUser?.id;
  }

  logger.info(base);
}

/**
 * Issue a fresh access + refresh token pair for a user and set the auth
 * cookies. The refresh token is stored as a hash in `shopora_refresh_tokens`
 * keyed by its JWT `jti` (the database row id) so it can be rotated and
 * revoked.
 */
export async function issueAuthTokens(
  response: Response,
  user: { id: number; role: string; sessionVersion: number },
): Promise<void> {
  const rawRefreshToken = randomRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const [inserted] = await db
    .insert(refreshTokensTable)
    .values({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + refreshTokenMaxAgeMs),
    })
    .returning({ id: refreshTokensTable.id });

  const accessToken = await signAccessToken({
    sub: user.id,
    role: user.role,
    sv: user.sessionVersion,
  });
  const refreshToken = await signRefreshToken({
    sub: user.id,
    jti: String(inserted.id),
  });

  setAuthCookies(response, accessToken, refreshToken);
}

function randomRefreshToken(): string {
  return randomBytes(32).toString("hex");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
