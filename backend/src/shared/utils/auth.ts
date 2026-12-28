import argon2 from "argon2";
import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { logger } from "../../config/logger";

export type ShoporaRole = "customer" | "admin";

export type ShoporaPrincipal = {
  id: number;
  role: ShoporaRole;
  mfaVerified: boolean;
};

export interface ShoporaSessionFields {
  userId?: number;
  role?: ShoporaRole;
  mfaVerified?: boolean;
  sessionVersion?: number;
  mfaLoginPending?: { userId: number; at: number };
  mfaSetupPending?: { userId: number; at: number };
}

declare global {
  namespace Express {
    interface Request {
      shoporaUser?: ShoporaPrincipal;
    }
  }
}

const cookieName = "shopora_session";
const mfaVerificationWindowMs = 30 * 60 * 1000;

function shoporaSession(request: Request): ShoporaSessionFields {
  return request.session as unknown as ShoporaSessionFields;
}

export { shoporaSession };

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

/**
 * Regenerate the session while preserving the CSRF token so the
 * `shopora_csrf` cookie stays consistent with the new session. Without this,
 * login/register (which regenerate the session) leave the cookie stale and the
 * next mutating request fails CSRF validation.
 */
export function regeneratePreservingCsrf(request: Request): Promise<void> {
  const csrfToken = (request.session as unknown as { csrfToken?: string }).csrfToken;
  return new Promise<void>((resolve, reject) => {
    request.session.regenerate((err) => {
      if (err) {
        reject(err);
        return;
      }
      if (csrfToken !== undefined) {
        (request.session as unknown as { csrfToken?: string }).csrfToken = csrfToken;
      }
      resolve();
    });
  });
}

export async function establishSession(
  request: Request,
  userId: number,
  role: ShoporaRole,
): Promise<void> {
  await regeneratePreservingCsrf(request);
  const [user] = await db
    .select({ sessionVersion: usersTable.sessionVersion })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  const session = shoporaSession(request);
  session.userId = userId;
  session.role = role;
  session.sessionVersion = user?.sessionVersion ?? 0;
  session.mfaVerified = false;
  request.shoporaUser = { id: userId, role, mfaVerified: false };
}

export function clearSession(request: Request, response: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    request.session.destroy((err) => {
      if (err) {
        reject(err);
        return;
      }
      const opts = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: "/",
      };
      // Clear with the exact attributes used when the cookie was set, plus a
      // few common variants, to handle browsers/proxies that stored the cookie
      // with slightly different attributes.
      response.clearCookie(cookieName, opts);
      response.clearCookie(cookieName, { ...opts, path: "/" });
      response.clearCookie(cookieName, { path: "/" });
      response.cookie(cookieName, "", { ...opts, maxAge: 0, expires: new Date(0) });
      response.clearCookie("shopora_csrf", { path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" });
      resolve();
    });
  });
}

export async function requireAuth(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const session = shoporaSession(request);
  const userId = session.userId;
  const role = session.role;
  if (typeof userId !== "number" || typeof role !== "string") {
    response.status(401).json({ error: "Sign in to continue." });
    return;
  }

  const [user] = await db
    .select({ id: usersTable.id, role: usersTable.role, sessionVersion: usersTable.sessionVersion })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user || (user.role !== "customer" && user.role !== "admin")) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }

  if (session.sessionVersion !== user.sessionVersion || session.role !== user.role) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }

  request.shoporaUser = {
    id: user.id,
    role: user.role,
    mfaVerified: Boolean(session.mfaVerified),
  };
  next();
}

export function requireMfaSetup(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const session = shoporaSession(request);
  const pending = session.mfaSetupPending;
  const userId = request.shoporaUser?.id;
  if (!pending?.userId || pending.userId !== userId) {
    response.status(401).json({ error: "MFA setup session is required." });
    return;
  }
  if (Date.now() - pending.at > mfaVerificationWindowMs) {
    session.mfaSetupPending = undefined;
    response.status(401).json({ error: "MFA setup session expired." });
    return;
  }
  next();
}

export function requireMfaLogin(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const session = shoporaSession(request);
  const pending = session.mfaLoginPending;
  if (!pending?.userId) {
    response.status(401).json({ error: "MFA verification is required." });
    return;
  }
  if (Date.now() - pending.at > mfaVerificationWindowMs) {
    session.mfaLoginPending = undefined;
    response.status(401).json({ error: "MFA verification session expired." });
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
