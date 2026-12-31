import { SignJWT, jwtVerify, type JWTPayload } from "jose";

function loadSecret(name: string): Uint8Array {
  const configured = process.env[name];
  if (configured) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${name} must be set in production`);
  }
  return new TextEncoder().encode(`dev-${name}-do-not-use-in-production`);
}

const ACCESS_SECRET = loadSecret("JWT_ACCESS_SECRET");
const REFRESH_SECRET = loadSecret("JWT_REFRESH_SECRET");
const PREAUTH_SECRET = loadSecret("JWT_PREAUTH_SECRET");

export const accessTokenMaxAgeMs = 15 * 60 * 1000;
export const refreshTokenMaxAgeMs = 7 * 24 * 60 * 60 * 1000;
export const preAuthTokenMaxAgeMs = 5 * 60 * 1000;

export interface AccessTokenPayload {
  sub: number;
  role: string;
  sv: number;
}

export interface RefreshTokenPayload {
  sub: number;
  jti: string;
}

export interface PreAuthTokenPayload {
  sub: number;
  purpose: "mfa" | "mfa-setup";
}

function verifyJwt<TPayload extends object>(
  token: string,
  secret: Uint8Array,
): Promise<TPayload | null> {
  return jwtVerify(token, secret, { algorithms: ["HS256"] })
    .then(({ payload }) => payload as unknown as TPayload)
    .catch(() => null);
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({ ...payload } as unknown as JWTPayload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(ACCESS_SECRET);
}

export async function signRefreshToken(payload: RefreshTokenPayload): Promise<string> {
  return new SignJWT({ ...payload } as unknown as JWTPayload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(REFRESH_SECRET);
}

export async function signPreAuthToken(payload: PreAuthTokenPayload): Promise<string> {
  return new SignJWT({ ...payload } as unknown as JWTPayload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(PREAUTH_SECRET);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  return verifyJwt(token, ACCESS_SECRET);
}

export async function verifyRefreshToken(token: string): Promise<RefreshTokenPayload | null> {
  return verifyJwt(token, REFRESH_SECRET);
}

export async function verifyPreAuthToken(token: string): Promise<PreAuthTokenPayload | null> {
  return verifyJwt(token, PREAUTH_SECRET);
}
