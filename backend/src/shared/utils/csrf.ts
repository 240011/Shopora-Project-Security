import type { Request, Response, NextFunction } from "express";
import { randomBytes } from "node:crypto";

const cookieName = "shopora_csrf";
const headerName = "x-csrf-token";

function shoporaSession(request: Request): { csrfToken?: string } {
  return request.session as unknown as { csrfToken?: string };
}

export function csrfProtection(request: Request, response: Response, next: NextFunction): void {
  const session = shoporaSession(request);

  if (!session.csrfToken) {
    session.csrfToken = randomBytes(32).toString("hex");
  }
  const token = session.csrfToken;

  response.cookie(cookieName, token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }

  const provided = request.get(headerName);
  if (!provided || provided !== token) {
    response.status(403).json({ error: "Invalid CSRF token." });
    return;
  }
  next();
}

export function getCsrfToken(request: Request): string | undefined {
  return shoporaSession(request).csrfToken;
}