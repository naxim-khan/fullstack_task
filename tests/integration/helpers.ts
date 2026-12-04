import { expect } from "vitest";
import type { Actor } from "@/domain/actor";
import type { Provider } from "@/generated/prisma/enums";
import type {
  MailboxProvider,
  ProviderRegistry,
  ProvisionRequest,
  ProvisionResult,
} from "@/server/providers/mailbox-provider";
import { prisma } from "@/server/db";
import { databaseName } from "./test-db";

/** Empties all tables and creates two customers and one admin. Refuses to touch a non-_test DB. */
export async function resetDatabase(): Promise<{ alice: Actor; bob: Actor; admin: Actor }> {
  expect(databaseName(process.env.DATABASE_URL ?? "")).toMatch(/_test$/);
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "sessions", "audit_entries", "mailboxes", "orders", "users" RESTART IDENTITY CASCADE',
  );
  const mk = (email: string, role: "ADMIN" | "CUSTOMER") =>
    prisma.user.create({ data: { email, name: email, role, passwordHash: "x" } });
  const [a, b, ad] = await Promise.all([
    mk("alice@test.local", "CUSTOMER"),
    mk("bob@test.local", "CUSTOMER"),
    mk("admin@test.local", "ADMIN"),
  ]);
  return {
    alice: { userId: a.id, role: a.role },
    bob: { userId: b.id, role: b.role },
    admin: { userId: ad.id, role: ad.role },
  };
}

/**
 * Deterministic test provider. Addresses in `failing` fail and every other address succeeds. It
 * records every call, so tests can assert that each mailbox was sent exactly once.
 */
export class ScriptedProvider implements MailboxProvider {
  readonly calls: string[] = [];
  failing = new Set<string>();

  constructor(
    readonly name: Provider,
    private readonly opts: {
      delayMs?: number;
      onCall?: (req: ProvisionRequest) => Promise<void>;
      throwFor?: Set<string>;
    } = {},
  ) {}

  async provisionMailbox(req: ProvisionRequest): Promise<ProvisionResult> {
    this.calls.push(req.address);
    await this.opts.onCall?.(req);
    if (this.opts.delayMs) await new Promise((r) => setTimeout(r, this.opts.delayMs));
    if (this.opts.throwFor?.has(req.address)) throw new Error(`network error for ${req.address}`);
    if (this.failing.has(req.address)) return { ok: false, error: `scripted failure for ${req.address}` };
    return { ok: true, externalId: `${this.name.toLowerCase()}-${req.address}` };
  }
}

export function scriptedRegistry(
  opts?: ConstructorParameters<typeof ScriptedProvider>[1],
): ProviderRegistry & { GOOGLE: ScriptedProvider; MICROSOFT: ScriptedProvider } {
  return { GOOGLE: new ScriptedProvider("GOOGLE", opts), MICROSOFT: new ScriptedProvider("MICROSOFT", opts) };
}

export function countBy<T>(items: readonly T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const it of items) m.set(it, (m.get(it) ?? 0) + 1);
  return m;
}
