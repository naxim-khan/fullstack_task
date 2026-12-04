import { inject } from "vitest";

// Runs in each test worker before the test file is imported, so src/server/db.ts connects to the
// test database instead of the dev one.
process.env.DATABASE_URL = inject("testDatabaseUrl");
