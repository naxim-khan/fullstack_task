/**
 * Dev-only reuse of one database client across hot reloads, keyed by the client *class*.
 *
 * Why the key matters: `next dev` re-evaluates modules on change but keeps `globalThis`. Caching a
 * single instance there meant that after `prisma generate` added a model (e.g. `Session`), a
 * long-running dev server kept serving the old instance, built from the old generated client, and
 * `db.session` was undefined, so login returned 500. Each evaluation of the generated client
 * module produces a new class, so a cache keyed by class hands out a fresh instance after
 * regeneration and still reuses it across ordinary hot reloads.
 *
 * Superseded instances are not disconnected: another module evaluation may still hold one. That
 * costs one idle pool per regeneration, in development only.
 */
export type ClientStore<C> = Map<abstract new (...args: never[]) => C, C>;

export function reuseOrCreate<C>(
  store: ClientStore<C>,
  ClientClass: abstract new (...args: never[]) => C,
  create: () => C,
): C {
  const cached = store.get(ClientClass);
  if (cached) return cached;
  const client = create();
  store.set(ClientClass, client);
  return client;
}
