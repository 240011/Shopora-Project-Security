import { randomBytes } from "node:crypto";
import { Router, type IRouter, type Request } from "express";
import z from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  ChangePasswordBody,
  CreateAddressBody,
  CreateAddressResponse,
  GetAddressesResponse,
  GetCurrentUserResponse,
  LoginBody,
  LoginResponse,
  RegisterBody,
  RegisterResponse,
  UpdateAccountBody,
  UpdateAccountResponse,
} from "@workspace/api-zod";
import {
  addressesTable,
  db,
  mfaFactorsTable,
  passwordResetTokensTable,
  usersTable,
} from "@workspace/db";
import {
  auditLog,
  clearSession,
  establishSession,
  hashPassword,
  publicUser,
  requireAuth,
  requireMfaLogin,
  requireMfaSetup,
  shoporaSession,
  type ShoporaRole,
  verifyPassword,
  validatePasswordPolicy,
} from "../../shared/utils/auth";
import { logger } from "../../config/logger";
import {
  consumeRecoveryCode,
  encrypt,
  generateQrCode,
  generateRecoveryCodes,
  generateTotpSecret,
  getMfaFactor,
  hashRecoveryCode,
  verifyTotpToken,
  recordTotpTimeStep,
} from "../../shared/utils/mfa";

const router: IRouter = Router();

const verifyMfaBody = z.object({
  code: z.string().min(1).max(64),
});
const disableMfaBody = z.object({
  password: z.string().min(1),
});
const mfaStatusResponse = z.object({
  enabled: z.boolean(),
});

function accountEmail(value: string): string {
  return value.trim().toLowerCase();
}

const dummyPasswordHash =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

async function recordLoginResult(
  request: Request,
  email: string,
  success: boolean,
  mfaRequired: boolean,
  reason?: string,
): Promise<void> {
  auditLog(
    request,
    success ? "auth.login.success" : "auth.login.failure",
    {
      email,
      mfaRequired,
      reason,
    },
  );
}

router.post("/auth/register", async (request, response): Promise<void> => {
  const parsed = RegisterBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }

  const email = accountEmail(parsed.data.email);
  const policyError = validatePasswordPolicy(parsed.data.password, {
    email,
    name: parsed.data.name,
  });
  if (policyError) {
    response.status(400).json({ error: policyError });
    return;
  }

  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (existing) {
    response.status(409).json({ error: "An account with that email already exists." });
    return;
  }

  const configuredAdminEmail = process.env.SHOPORA_ADMIN_EMAIL
    ? accountEmail(process.env.SHOPORA_ADMIN_EMAIL)
    : "";
  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db
    .insert(usersTable)
    .values({
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      role: configuredAdminEmail === email ? "admin" : "customer",
    })
    .returning();
  await establishSession(request, user.id, user.role as ShoporaRole);
  auditLog(request, "auth.register", { userId: user.id, role: user.role });
  response.status(201).json(RegisterResponse.parse({ user: publicUser(user) }));
});

router.post("/auth/login", async (request, response): Promise<void> => {
  const parsed = LoginBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }

  const email = accountEmail(parsed.data.email);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  const passwordValid =
    user !== undefined
      ? await verifyPassword(parsed.data.password, user.passwordHash)
      : await verifyPassword(parsed.data.password, dummyPasswordHash);

  if (!user || !passwordValid) {
    await recordLoginResult(request, email, false, false, "invalid_credentials");
    response.status(401).json({ error: "Email or password is incorrect." });
    return;
  }

  const factor = await getMfaFactor(user.id);
  const mfaEnabled = Boolean(factor?.enabled);

  if (mfaEnabled) {
    const session = shoporaSession(request);
    session.mfaLoginPending = { userId: user.id, at: Date.now() };
    await recordLoginResult(request, email, true, true, "mfa_required");
    response.status(202).json({ mfaRequired: true, userId: user.id });
    return;
  }

  await establishSession(request, user.id, user.role as ShoporaRole);
  await recordLoginResult(request, email, true, false);
  response.json(LoginResponse.parse({ user: publicUser(user) }));
});

router.post("/auth/logout", requireAuth, async (request, response): Promise<void> => {
  auditLog(request, "auth.logout", { userId: request.shoporaUser!.id });
  await clearSession(request, response);
  response.sendStatus(204);
});

router.get("/auth/me", requireAuth, async (request, response): Promise<void> => {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, request.shoporaUser!.id))
    .limit(1);
  if (!user) {
    response.status(401).json({ error: "Your session has expired." });
    return;
  }
  const factor = await getMfaFactor(user.id);
  response.json(
    GetCurrentUserResponse.parse(publicUser({ ...user, mfaEnabled: Boolean(factor?.enabled) })),
  );
});

router.get("/auth/mfa/status", requireAuth, async (request, response): Promise<void> => {
  const userId = request.shoporaUser!.id;
  const factor = await getMfaFactor(userId);
  response.json(mfaStatusResponse.parse({ enabled: Boolean(factor?.enabled) }));
});

router.post(
  "/auth/mfa/enable",
  requireAuth,
  async (request, response): Promise<void> => {
    const userId = request.shoporaUser!.id;
    const existing = await getMfaFactor(userId);
    if (existing?.enabled) {
      response.status(409).json({ error: "Multi-factor authentication is already enabled." });
      return;
    }

    const [account] = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    const { secret, otpauthUrl } = generateTotpSecret(account?.email ?? String(userId));
    const encryptedSecret = encrypt(secret);
    const recoveryCodes = generateRecoveryCodes();
    const recoveryCodeHashes = await Promise.all(
      recoveryCodes.map((code) => hashRecoveryCode(code)),
    );

    await db
      .insert(mfaFactorsTable)
      .values({
        userId,
        kind: "totp",
        encryptedSecret,
        recoveryCodes: recoveryCodeHashes,
        enabled: false,
      })
      .onConflictDoUpdate({
        target: mfaFactorsTable.userId,
        set: {
          kind: "totp",
          encryptedSecret,
          recoveryCodes: recoveryCodeHashes,
          enabled: false,
        },
      });

    const setupSession = shoporaSession(request);
    setupSession.mfaSetupPending = { userId, at: Date.now() };

    const qrCode = await generateQrCode(otpauthUrl);
    auditLog(request, "auth.mfa.setup_started", { userId });
    response.status(201).json({ qrCode, otpauthUrl, recoveryCodes });
  },
);

router.post(
  "/auth/mfa/confirm-enable",
  requireAuth,
  requireMfaSetup,
  async (request, response): Promise<void> => {
    const parsed = verifyMfaBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }

    const userId = request.shoporaUser!.id;
    const factor = await getMfaFactor(userId);
    if (!factor || !factor.encryptedSecret) {
      response.status(401).json({ error: "MFA setup not found." });
      return;
    }

    const result = verifyTotpToken(factor.encryptedSecret, parsed.data.code, factor.lastTotpTimeStep);
    const valid = result.valid;
    if (!valid) {
      auditLog(request, "auth.mfa.confirm_failure", { userId });
      response.status(401).json({ error: "Invalid verification code." });
      return;
    }

    await db
      .update(mfaFactorsTable)
      .set({ enabled: true, lastTotpTimeStep: result.timeStep ?? null })
      .where(eq(mfaFactorsTable.userId, userId));
    await db
      .update(usersTable)
      .set({ sessionVersion: sql`${usersTable.sessionVersion} + 1` })
      .where(eq(usersTable.id, userId));
    const setupSession = shoporaSession(request);
    setupSession.mfaSetupPending = undefined;
    setupSession.mfaVerified = true;
    auditLog(request, "auth.mfa.enabled", { userId });
    response.sendStatus(204);
  },
);

router.post(
  "/auth/mfa/verify",
  requireMfaLogin,
  async (request, response): Promise<void> => {
    try {
      const parsed = verifyMfaBody.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.message });
        return;
      }

      const loginSession = shoporaSession(request);
      const { userId } = loginSession.mfaLoginPending!;
      const [user] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);
      if (!user) {
        response.status(401).json({ error: "Your session has expired." });
        return;
      }

      const factor = await getMfaFactor(userId);
      let valid = false;
      if (factor?.encryptedSecret) {
        try {
          const result = verifyTotpToken(factor.encryptedSecret, parsed.data.code, factor.lastTotpTimeStep);
          valid = result.valid;
          if (valid && result.timeStep != null) {
            await recordTotpTimeStep(userId, result.timeStep);
          }
        } catch {
          valid = false;
        }
      }
      if (!valid && factor) {
        valid = await consumeRecoveryCode(userId, parsed.data.code);
      }

      if (!valid) {
        auditLog(request, "auth.mfa.login_failure", { userId });
        response.status(401).json({ error: "Invalid verification code." });
        return;
      }

      await establishSession(request, user.id, user.role as ShoporaRole);
      const verifiedSession = shoporaSession(request);
      verifiedSession.mfaVerified = true;
      auditLog(request, "auth.login.success", { userId, mfaRequired: true, mfaCompleted: true });
      const factorAfter = await getMfaFactor(user.id);
      response.json(
        LoginResponse.parse({
          user: publicUser({ ...user, mfaEnabled: Boolean(factorAfter?.enabled) }),
        }),
      );
    } catch (err) {
      logger.error({ err }, "MFA verification failed");
      response.status(500).json({ error: "Unable to complete verification." });
    }
  },
);

router.post(
  "/auth/mfa/disable",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = disableMfaBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }

    const userId = request.shoporaUser!.id;
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      response.status(401).json({ error: "Current password is incorrect." });
      return;
    }

    await db
      .delete(mfaFactorsTable)
      .where(eq(mfaFactorsTable.userId, userId));
    await db
      .update(usersTable)
      .set({ sessionVersion: sql`${usersTable.sessionVersion} + 1` })
      .where(eq(usersTable.id, userId));
    const disableSession = shoporaSession(request);
    disableSession.mfaVerified = false;
    auditLog(request, "auth.mfa.disabled", { userId });
    response.sendStatus(204);
  },
);

router.patch("/account", requireAuth, async (request, response): Promise<void> => {
  const parsed = UpdateAccountBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }

  const values: { name?: string; phone?: string | null } = {};
  if (parsed.data.name !== undefined) values.name = parsed.data.name.trim();
  if (parsed.data.phone !== undefined) values.phone = parsed.data.phone;
  const [user] = await db
    .update(usersTable)
    .set(values)
    .where(eq(usersTable.id, request.shoporaUser!.id))
    .returning();
  if (!user) {
    response.status(404).json({ error: "Account not found." });
    return;
  }
  auditLog(request, "auth.profile_updated", { userId: user.id });
  response.json(UpdateAccountResponse.parse(publicUser(user)));
});

router.patch(
  "/account/password",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = ChangePasswordBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, request.shoporaUser!.id))
      .limit(1);
    if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
      response.status(400).json({ error: "Current password is incorrect." });
      return;
    }

    const policyError = validatePasswordPolicy(parsed.data.newPassword, {
      email: user.email,
      name: user.name,
    });
    if (policyError) {
      response.status(400).json({ error: policyError });
      return;
    }

    await db
      .update(usersTable)
      .set({ passwordHash: await hashPassword(parsed.data.newPassword) })
      .where(eq(usersTable.id, user.id));
    await db
      .update(usersTable)
      .set({ sessionVersion: sql`${usersTable.sessionVersion} + 1` })
      .where(eq(usersTable.id, user.id));
    await clearSession(request, response);
    auditLog(request, "auth.password_changed", { userId: user.id });
    response.sendStatus(204);
  },
);

router.get(
  "/account/addresses",
  requireAuth,
  async (request, response): Promise<void> => {
    const rows = await db
      .select()
      .from(addressesTable)
      .where(eq(addressesTable.userId, request.shoporaUser!.id))
      .orderBy(desc(addressesTable.isDefault), addressesTable.id);
    response.json(GetAddressesResponse.parse(rows));
  },
);

router.post(
  "/account/addresses",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = CreateAddressBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const userId = request.shoporaUser!.id;
    const addressValues = parsed.data;
    const isDefault = addressValues.isDefault ?? false;
    if (isDefault) {
      await db
        .update(addressesTable)
        .set({ isDefault: false })
        .where(eq(addressesTable.userId, userId));
    }
    const existing = await db
      .select({ id: addressesTable.id })
      .from(addressesTable)
      .where(eq(addressesTable.userId, userId))
      .limit(1);
    const [address] = await db
      .insert(addressesTable)
      .values({
        userId,
        ...addressValues,
        isDefault: isDefault || existing.length === 0,
      })
      .returning();
    response
      .status(201)
      .json(CreateAddressResponse.parse(address));
  },
);

router.delete(
  "/account/addresses/:id",
  requireAuth,
  async (request, response): Promise<void> => {
    const userId = request.shoporaUser!.id;
    const addressId = Number(request.params.id);

    const deleted = await db
      .delete(addressesTable)
      .where(
        and(
          eq(addressesTable.id, addressId),
          eq(addressesTable.userId, userId),
        ),
      )
      .returning();

    if (deleted.length === 0) {
      response.status(404).json({ error: "Address not found." });
      return;
    }

    response.status(200).json({ message: "Address deleted successfully." });
  },
);

router.post("/auth/forgot-password", async (request, response): Promise<void> => {
  const parsed = z.object({ email: z.string().email() }).safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }
  const email = accountEmail(parsed.data.email);
  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  // Always respond success to avoid email enumeration.
  if (!user) {
    response.json({ message: "If that email exists, a reset link has been sent." });
    return;
  }

  const token = randomBytes(32).toString("hex");
  const { createHash } = await import("node:crypto");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await db.insert(passwordResetTokensTable).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  // In production, email this token. Returned here for development/testing.
  response.json({ message: "If that email exists, a reset link has been sent.", token });
});

router.post("/auth/reset-password", async (request, response): Promise<void> => {
  const parsed = z
    .object({ token: z.string().min(1), newPassword: z.string().min(8).max(128) })
    .safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }

  const { createHash } = await import("node:crypto");
  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");

  const [record] = await db
    .select()
    .from(passwordResetTokensTable)
    .where(eq(passwordResetTokensTable.tokenHash, tokenHash))
    .limit(1);

  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    response.status(400).json({ error: "Invalid or expired reset token." });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, record.userId))
    .limit(1);
  if (!user) {
    response.status(400).json({ error: "Invalid or expired reset token." });
    return;
  }

  const policyError = validatePasswordPolicy(parsed.data.newPassword, {
    email: user.email,
    name: user.name,
  });
  if (policyError) {
    response.status(400).json({ error: policyError });
    return;
  }

  await db
    .update(usersTable)
    .set({
      passwordHash: await hashPassword(parsed.data.newPassword),
      sessionVersion: sql`${usersTable.sessionVersion} + 1`,
    })
    .where(eq(usersTable.id, user.id));

  await db
    .update(passwordResetTokensTable)
    .set({ usedAt: new Date() })
    .where(eq(passwordResetTokensTable.id, record.id));

  auditLog(request, "auth.password_reset", { userId: user.id });
  response.sendStatus(204);
});

export default router;
