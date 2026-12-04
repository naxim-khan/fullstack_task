/**
 * Runs once before the integration project: creates the test database if missing, applies all
 * migrations, and hands its URL to the test workers (see setup-env.ts).
 */
import type { TestProject } from "vitest/node";
import { prepareTestDatabase } from "./test-db";

export default async function setup(project: TestProject): Promise<void> {
  project.provide("testDatabaseUrl", await prepareTestDatabase());
}

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}
