import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { InvalidCredentialsError, ValidationError } from "@/domain/errors";
import { prisma } from "@/server/db";
import {
  getUserBySessionToken,
  hashSessionToken,
  login,
  logout,
  SESSION_TTL_MS,
} from "@/server/services/auth-service";
import { findUserBySessionHash } from "@/server/repositories/auth-repository";
import { resetDatabase } from "./helpers";

const PASSWORDS = { "admin@test.local": "admin-pass-1", "alice@test.local": "alice-pass-1" };

beforeEach(async () => {
  await resetDatabase();
  // resetDatabase stores a placeholder hash. Give two users real bcrypt hashes.
  for (const [email, password] of Object.entries(PASSWORDS)) {
    await prisma.user.update({ where: { email }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("auth service (PostgreSQL)", () => {
  it.each([
    ["admin@test.local", "admin-pass-1", "ADMIN"],
    ["alice@test.local", "alice-pass-1", "CUSTOMER"],
  ] as const)("logs in %s and resolves the user and role from the session", async (email, password, role) => {
    const { token, user, expiresAt } = await login({ email, password });

    expect(user).toEqual({ id: expect.any(String), email, name: email, role });
    expect(user).not.toHaveProperty("passwordHash");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 random bytes, base64url
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + SESSION_TTL_MS - 60_000);

    expect(await getUserBySessionToken(token)).toEqual(user);
  });

  it("stores only a SHA-256 hash of the session token, never the token itself", async () => {
    const { token } = await login({ email: "alice@test.local", password: "alice-pass-1" });

    const sessions = await prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.tokenHash).toBe(hashSessionToken(token));
    expect(sessions[0]?.tokenHash).not.toBe(token);
  });

  it("treats the email case-insensitively and ignores surrounding spaces", async () => {
    const { user } = await login({ email: "  ALICE@Test.Local ", password: "alice-pass-1" });
    expect(user.email).toBe("alice@test.local");
  });

  it.each([
    ["wrong password", { email: "alice@test.local", password: "nope" }],
    ["unknown email", { email: "nobody@test.local", password: "alice-pass-1" }],
    ["another user's password", { email: "admin@test.local", password: "alice-pass-1" }],
    ["password with different case", { email: "alice@test.local", password: "ALICE-PASS-1" }],
  ])("rejects %s with the same generic error and creates no session", async (_label, input) => {
    const err = await login(input).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(InvalidCredentialsError);
    expect((err as Error).message).toBe("Invalid email or password");
    expect(await prisma.session.count()).toBe(0);
  });

  it("rejects a missing email or password as a validation error", async () => {
    await expect(login({ email: "", password: "x" })).rejects.toBeInstanceOf(ValidationError);
    await expect(login({ email: "alice@test.local" })).rejects.toBeInstanceOf(ValidationError);
    await expect(login(null)).rejects.toBeInstanceOf(ValidationError);
    expect(await prisma.session.count()).toBe(0);
  });

  it("returns null for a missing or unknown session token", async () => {
    expect(await getUserBySessionToken(undefined)).toBeNull();
    expect(await getUserBySessionToken("not-a-real-token")).toBeNull();
  });

  it("expiry is enforced by the server: an expired session returns null and its row is deleted", async () => {
    const { token } = await login({ email: "alice@test.local", password: "alice-pass-1" });
    const tokenHash = hashSessionToken(token);

    // Still valid one minute before expiry.
    await prisma.session.update({ where: { tokenHash }, data: { expiresAt: new Date(Date.now() + 60_000) } });
    expect(await getUserBySessionToken(token)).not.toBeNull();

    // Expired one minute ago (the cookie may still be in the browser; the server decides).
    await prisma.session.update({ where: { tokenHash }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    expect(await getUserBySessionToken(token)).toBeNull();
    expect(await prisma.session.count({ where: { tokenHash } })).toBe(0);
  });

  it("expiry does not depend on the database session's TimeZone", async () => {
    const { token } = await login({ email: "alice@test.local", password: "alice-pass-1" });
    const tokenHash = hashSessionToken(token);
    // Expires in 1 minute. A naive `expires_at > now()` under UTC+5 would compare the stored UTC
    // value as if it were local time and treat the session as expired for 5 hours.
    await prisma.session.update({ where: { tokenHash }, data: { expiresAt: new Date(Date.now() + 60_000) } });

    const user = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'Asia/Karachi'");
      return findUserBySessionHash(tx, tokenHash);
    });
    expect(user?.email).toBe("alice@test.local");
  });

  it("logging in again with an existing cookie revokes that old session (rotation)", async () => {
    const first = await login({ email: "alice@test.local", password: "alice-pass-1" });
    const second = await login(
      { email: "alice@test.local", password: "alice-pass-1" },
      { previousToken: first.token },
    );

    expect(second.token).not.toBe(first.token);
    expect(await getUserBySessionToken(first.token)).toBeNull();
    expect(await getUserBySessionToken(second.token)).not.toBeNull();
    expect(await prisma.session.count()).toBe(1);
  });

  it("a failed login does not revoke the session the browser already had", async () => {
    const first = await login({ email: "alice@test.local", password: "alice-pass-1" });
    await expect(
      login({ email: "alice@test.local", password: "wrong" }, { previousToken: first.token }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(await getUserBySessionToken(first.token)).not.toBeNull();
  });

  it("logout deletes only that session; the same token stops working", async () => {
    const a = await login({ email: "alice@test.local", password: "alice-pass-1" });
    const b = await login({ email: "alice@test.local", password: "alice-pass-1" });

    await logout(a.token);

    expect(await getUserBySessionToken(a.token)).toBeNull();
    expect(await getUserBySessionToken(b.token)).not.toBeNull();
    expect(await prisma.session.count()).toBe(1);

    await expect(logout(a.token)).resolves.toBeUndefined(); // second logout is harmless
    await expect(logout(undefined)).resolves.toBeUndefined();
  });

  it("a role change in the database is reflected on the next request (role is not stored in the cookie)", async () => {
    const { token, user } = await login({ email: "alice@test.local", password: "alice-pass-1" });
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });

    expect((await getUserBySessionToken(token))?.role).toBe("ADMIN");
  });
});
