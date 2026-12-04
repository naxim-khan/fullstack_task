/**
 * End-to-end setup: prepare the test database, load the real seed users (bcrypt hashes from
 * prisma/seed.ts), then start the production build (`next start`) against that database.
 * Requires `next build` first. `npm run test:e2e` does both.
 */
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import type { TestProject } from "vitest/node";
import { PrismaClient } from "../../src/generated/prisma/client";
import { prepareTestDatabase } from "../integration/test-db";

export default async function setup(project: TestProject) {
  if (!existsSync(".next/BUILD_ID")) {
    throw new Error("No production build found. Run `npm run build` (or `npm run test:e2e`).");
  }

  const databaseUrl = await prepareTestDatabase();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    await db.$executeRawUnsafe(
      'TRUNCATE TABLE "sessions", "audit_entries", "mailboxes", "orders", "users" RESTART IDENTITY CASCADE',
    );
  } finally {
    await db.$disconnect();
  }
  execFileSync("npx", ["prisma", "db", "seed"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "pipe",
  });

  const port = Number(process.env.E2E_PORT ?? 3100);
  const baseUrl = `http://localhost:${port}`;
  if (await isUp(baseUrl)) throw new Error(`Port ${port} is already in use. Set E2E_PORT.`);

  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, DATABASE_URL: databaseUrl, APP_ORIGIN: baseUrl, NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  // Everything the server prints goes to a file the tests inspect (no secrets in logs).
  const serverLogPath = join(tmpdir(), `mom-e2e-server-${port}.log`);
  const logFile = createWriteStream(serverLogPath, { flags: "w" });
  let output = "";
  const capture = (d: Buffer) => {
    output += d.toString();
    logFile.write(d);
  };
  server.stdout.on("data", capture);
  server.stderr.on("data", capture);

  const deadline = Date.now() + 30_000;
  while (!(await isUp(baseUrl))) {
    if (server.exitCode !== null || Date.now() > deadline) {
      server.kill();
      throw new Error(`next start did not come up on ${baseUrl}:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  project.provide("baseUrl", baseUrl);
  project.provide("serverLogPath", serverLogPath);
  project.provide("testDatabaseUrl", databaseUrl);

  return () => {
    server.kill("SIGTERM");
    logFile.end();
  };
}

async function isUp(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
    return res.status === 200;
  } catch {
    return false;
  }
}

declare module "vitest" {
  export interface ProvidedContext {
    baseUrl: string;
    serverLogPath: string;
  }
}
