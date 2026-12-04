/**
 * Login, logout and session resolution. Framework-agnostic: callers pass the raw cookie token in
 * and set the cookie from the returned token. Only a SHA-256 hash of the token is stored.
 */
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { PrismaClient, Role } from "@/generated/prisma/client";
import { parseLoginInput } from "@/domain/auth/login-input";
import { InvalidCredentialsError } from "@/domain/errors";
import {
  deleteExpiredSessionByHash,
  deleteSessionByHash,
  findUserByEmail,
  findUserBySessionHash,
  insertSession,
} from "@/server/repositories/auth-repository";
import { prisma } from "@/server/db";

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** What the rest of the app gets to know about the signed-in user. Never the password hash. */
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface LoginResult {
  /** Raw session token for the cookie. It is never stored. */
  token: string;
  expiresAt: Date;
  user: SessionUser;
}

// bcrypt hash of a random string. Compared against when the email is unknown, so a wrong email
// takes as long as a wrong password and response time does not reveal which accounts exist.
const DUMMY_HASH = "$2b$10$P05Jj1aP0M5HYd2Ktq.9QuJSD8Um8e6BAPKdfuzlAXJH2g0ycFDgW";

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface LoginOptions {
  /** Token from the cookie the browser already had. Revoked on a successful login (rotation). */
  previousToken?: string;
  db?: PrismaClient;
  now?: Date;
}

export async function login(
  rawInput: unknown,
  { previousToken, db = prisma, now = new Date() }: LoginOptions = {},
): Promise<LoginResult> {
  const { email, password } = parseLoginInput(rawInput);

  const user = await findUserByEmail(db, email);
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) throw new InvalidCredentialsError();

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.$transaction(async (tx) => {
    // A new login always gets a fresh token. A session that was already in the browser is ended,
    // so an old or planted cookie does not stay valid next to the new one.
    if (previousToken) await deleteSessionByHash(tx, hashSessionToken(previousToken));
    await insertSession(tx, { userId: user.id, tokenHash: hashSessionToken(token), expiresAt });
  });

  return {
    token,
    expiresAt,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

/**
 * Resolves the cookie token to its user, reading the role from the database every time. Returns
 * null when the token is missing, unknown or expired. An expired row is deleted when it is seen.
 */
export async function getUserBySessionToken(
  token: string | undefined,
  db: PrismaClient = prisma,
): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const user = await findUserBySessionHash(db, tokenHash);
  if (!user) await deleteExpiredSessionByHash(db, tokenHash);
  return user;
}

/** Deletes the session, so the same cookie no longer works anywhere. Safe to call twice. */
export async function logout(token: string | undefined, db: PrismaClient = prisma): Promise<void> {
  if (!token) return;
  await deleteSessionByHash(db, hashSessionToken(token));
}
