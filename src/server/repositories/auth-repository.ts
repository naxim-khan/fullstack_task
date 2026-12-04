/** Prisma access for users and login sessions. No business rules. */
import type { Role } from "@/generated/prisma/enums";
import type { Db } from "./order-repository";

export function findUserByEmail(db: Db, email: string) {
  return db.user.findUnique({ where: { email } });
}

export function insertSession(db: Db, data: { userId: string; tokenHash: string; expiresAt: Date }) {
  return db.session.create({ data });
}

export interface SessionUserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/**
 * The session's user, with the role read from `users` on every call. Expiry is checked by
 * PostgreSQL's clock in UTC (`expires_at` is a UTC `timestamp`), so it does not depend on the app
 * server's clock or on the DB session's TimeZone setting. Using the DB clock also avoids reading
 * the JS clock during a Next.js render.
 */
export async function findUserBySessionHash(db: Db, tokenHash: string): Promise<SessionUserRow | null> {
  const rows = await db.$queryRaw<SessionUserRow[]>`
    SELECT u.id::text AS id, u.email, u.name, u.role::text AS role
    FROM "sessions" s
    JOIN "users" u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > (now() AT TIME ZONE 'UTC')`;
  return rows[0] ?? null;
}

/** Deletes the row for this hash if it has expired. Returns rows deleted. */
export function deleteExpiredSessionByHash(db: Db, tokenHash: string) {
  return db.$executeRaw`
    DELETE FROM "sessions"
    WHERE token_hash = ${tokenHash} AND expires_at <= (now() AT TIME ZONE 'UTC')`;
}

export async function deleteSessionByHash(db: Db, tokenHash: string) {
  const { count } = await db.session.deleteMany({ where: { tokenHash } });
  return count;
}
