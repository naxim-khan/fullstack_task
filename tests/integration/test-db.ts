/**
 * Resolves the integration-test database URL. It uses TEST_DATABASE_URL, or else DATABASE_URL with
 * `_test` appended to the database name. It refuses to run if the name does not end in `_test`,
 * because the tests TRUNCATE tables.
 */
export function testDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL;
  const base = explicit ?? process.env.DATABASE_URL;
  if (!base) throw new Error("Set DATABASE_URL or TEST_DATABASE_URL (see .env.example)");

  const url = new URL(base);
  if (!explicit) url.pathname = `${url.pathname.replace(/\/$/, "")}_test`;

  const name = databaseName(url.toString());
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to run integration tests against "${name}": name must end in _test`);
  }
  return url.toString();
}

export function databaseName(connectionString: string): string {
  return decodeURIComponent(new URL(connectionString).pathname.slice(1));
}
