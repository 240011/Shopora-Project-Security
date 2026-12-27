import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import session from "express-session";
import pgSession from "connect-pg-simple";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "../config/logger";
import { csrfProtection } from "../shared/utils/csrf";
import { pool } from "@workspace/db";

const app: Express = express();
const cookieName = "shopora_session";
const allowedOrigins = (
  process.env.CORS_ORIGINS ??
  "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const storefrontAssetDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/generated_images",
);

if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

const PgSessionStore = pgSession(session);
const sessionMaxAgeSeconds = 60 * 60 * 24 * 7;

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(helmet());
app.use(cookieParser());
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret && process.env.NODE_ENV === "production") {
  throw new Error("SESSION_SECRET is required in production");
}

app.use(
  session({
    store: new PgSessionStore({
      pool,
      createTableIfMissing: false,
      tableName: "shopora_sessions",
      ttl: sessionMaxAgeSeconds,
      pruneSessionInterval: 60,
    }),
    secret: sessionSecret ?? "dev-secret-do-not-use-in-production",
    name: cookieName,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: sessionMaxAgeSeconds * 1000,
    },
  }),
);
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(
  "/api/shopora-assets",
  express.static(storefrontAssetDir, {
    dotfiles: "deny",
    fallthrough: false,
    index: false,
    maxAge: "1d",
  }),
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait and try again." },
  keyGenerator: (request) => {
    const email = request.body?.email;
    if (typeof email === "string" && email.trim()) {
      return `auth:${email.trim().toLowerCase()}`;
    }
    return ipKeyGenerator(request.ip ?? "unknown");
  },
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

const mfaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many MFA attempts. Please wait and try again." },
});
app.use("/api/auth/mfa", mfaLimiter);

app.use("/api", csrfProtection);
app.use("/api", router);

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction,
  ) => {
    logger.error({ err: error }, "Unhandled application error");

    response.status(500).json({
      error: "Internal server error.",
    });
  },
);

export default app;
