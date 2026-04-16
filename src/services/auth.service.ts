import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/password";
import { signAccessToken, signRefreshToken, verifyToken } from "@/lib/auth";
import { logAction } from "./audit.service";
import { v4 as uuidv4 } from "uuid";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface UserWithRole {
  id: string;
  email: string;
  roleId: string;
  role: { name: string };
}

type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type TokenStoreClient = Pick<TxClient, "refreshToken"> | Pick<typeof prisma, "refreshToken">;
const MAX_TRANSACTION_RETRIES = 3;

function isRetryableTransactionError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  );
}

async function runAuthTransaction<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (attempt < MAX_TRANSACTION_RETRIES - 1 && isRetryableTransactionError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new AuthError("Authentication could not be completed safely. Please try again.", 409);
}

// ─── Constants ────────────────────────────────────────────────────────────────

const REFRESH_TOKEN_EXPIRY_DAYS = 7;

// ─── Token Generation Helper ──────────────────────────────────────────────────

async function generateTokens(
  user: UserWithRole,
  family?: string,
  client: TokenStoreClient = prisma
): Promise<AuthTokens> {
  const payload = {
    userId: user.id,
    email: user.email,
    roleId: user.roleId,
    roleName: user.role.name,
  };

  const tokenFamily = family || uuidv4();

  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(payload),
    signRefreshToken(payload),
  ]);

  // Store refresh token server-side for rotation tracking
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

  await client.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      family: tokenFamily,
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

// ─── Register ─────────────────────────────────────────────────────────────────

export async function registerUser(
  email: string,
  password: string,
  roleId?: string
): Promise<AuthTokens> {
  // Check for existing user
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AuthError("A user with this email already exists", 409);
  }

  const selectedRole = roleId
    ? await prisma.role.findUnique({
        where: { id: roleId },
      })
    : await prisma.role.findUnique({
        where: { name: "Employee" },
      });

  if (!selectedRole) {
    if (roleId) {
      throw new AuthError("Selected role does not exist", 400);
    }
    throw new AuthError("Default role not configured. Run database seed.", 500);
  }

  // Hash password and create user
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      roleId: selectedRole.id,
    },
    include: { role: true },
  });

  // Audit log
  await logAction(user.id, "USER_REGISTER", "User", user.id, {
    email,
    method: "email",
    roleName: selectedRole.name,
  });

  return generateTokens(user);
}

// ─── Login ────────────────────────────────────────────────────────────────────

export async function loginUser(
  email: string,
  password: string
): Promise<AuthTokens> {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!user || !user.passwordHash) {
    throw new AuthError("Invalid email or password", 401);
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    throw new AuthError("Invalid email or password", 401);
  }

  // Audit log
  await logAction(user.id, "USER_LOGIN", "User", user.id, {
    email,
    method: "email",
  });

  return generateTokens(user);
}

// ─── Refresh (with rotation + reuse detection) ───────────────────────────────

/**
 * Refresh token rotation with reuse detection.
 *
 * 1. Look up the refresh token in the DB
 * 2. If the token is REVOKED → this is a replay attack.
 *    Revoke ALL tokens in the family (attacker and victim both logged out).
 * 3. If the token is valid → revoke it, issue a new one in the same family.
 */
export async function refreshSession(refreshTokenValue: string): Promise<AuthTokens> {
  // Verify JWT signature first
  let payload;
  try {
    payload = await verifyToken(refreshTokenValue);
  } catch {
    throw new AuthError("Invalid or expired refresh token", 401);
  }

  if (payload.type !== "refresh") {
    throw new AuthError("Invalid token type", 401);
  }

  const now = new Date();
  const result = await runAuthTransaction(
    async (tx: TxClient) => {
      const storedToken = await tx.refreshToken.findUnique({
        where: { token: refreshTokenValue },
      });

      if (!storedToken) {
        throw new AuthError("Refresh token not found", 401);
      }

      if (storedToken.expiresAt < now) {
        throw new AuthError("Refresh token expired", 401);
      }

      if (storedToken.revoked) {
        await tx.refreshToken.updateMany({
          where: { family: storedToken.family },
          data: { revoked: true },
        });

        return {
          reused: true as const,
          token: storedToken,
        };
      }

      const revokedToken = await tx.refreshToken.updateMany({
        where: {
          id: storedToken.id,
          revoked: false,
          expiresAt: { gte: now },
        },
        data: { revoked: true },
      });

      if (revokedToken.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { family: storedToken.family },
          data: { revoked: true },
        });

        return {
          reused: true as const,
          token: storedToken,
        };
      }

      const user = await tx.user.findUnique({
        where: { id: storedToken.userId },
        include: { role: true },
      });

      if (!user) {
        throw new AuthError("User not found", 401);
      }

      const tokens = await generateTokens(user, storedToken.family, tx);
      return {
        reused: false as const,
        tokens,
      };
    }
  );

  if (result.reused) {
    await logAction(result.token.userId, "TOKEN_REUSE_DETECTED", "RefreshToken", result.token.id, {
      family: result.token.family,
      message: "Potential token theft — all family tokens revoked",
    });

    throw new AuthError("Token reuse detected. Please login again.", 401);
  }

  return result.tokens;
}

// ─── Logout ───────────────────────────────────────────────────────────────────

/**
 * Revoke all refresh tokens for a user — full logout.
 */
export async function logoutUser(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revoked: false },
    data: { revoked: true },
  });

  await logAction(userId, "USER_LOGOUT", "User", userId);
}

// ─── OAuth Google ─────────────────────────────────────────────────────────────

export async function oauthGoogleLogin(
  googleProfile: { email: string; name?: string }
): Promise<AuthTokens> {
  // Get default Employee role for new OAuth users
  const employeeRole = await prisma.role.findUnique({
    where: { name: "Employee" },
  });
  if (!employeeRole) {
    throw new AuthError("Default role not configured. Run database seed.", 500);
  }

  // Upsert user — create if new, update provider if existing
  const user = await prisma.user.upsert({
    where: { email: googleProfile.email },
    update: { oauthProvider: "google" },
    create: {
      email: googleProfile.email,
      oauthProvider: "google",
      roleId: employeeRole.id,
    },
    include: { role: true },
  });

  // Audit log
  await logAction(user.id, "USER_LOGIN", "User", user.id, {
    email: googleProfile.email,
    method: "oauth_google",
  });

  return generateTokens(user);
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────

/**
 * Clean up expired refresh tokens — run periodically via cron or on-demand.
 */
export async function cleanupExpiredTokens(): Promise<number> {
  const result = await prisma.refreshToken.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return result.count;
}

// ─── Error Class ──────────────────────────────────────────────────────────────

export class AuthError extends Error {
  public statusCode: number;

  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}
