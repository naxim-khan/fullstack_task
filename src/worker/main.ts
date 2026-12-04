/**
 * Standalone provisioning worker: `npm run worker` (keeps polling) or `npm run worker -- --once`
 * (drains the queue, then exits). Several can run at once. The claim uses FOR UPDATE SKIP LOCKED.
 * This file only runs the loop. The logic lives in provisioning-service.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { createMockProviders } from "@/server/providers/mock-provider";
import { runOnce } from "@/server/services/provisioning-service";
import { prisma } from "@/server/db";

const workerId = process.env.WORKER_ID ?? `${hostname()}-${process.pid}-${randomUUID().slice(0, 6)}`;
const pollMs = Number(process.env.WORKER_POLL_MS ?? 2000);
const once = process.argv.includes("--once");
const providers = createMockProviders();

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (stopping) process.exit(1);
    console.log(`[worker ${workerId}] ${signal}: finishing current order, then exiting`);
    stopping = true;
  });
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const log = (msg: string) => console.log(`${new Date().toISOString()} [worker ${workerId}] ${msg}`);

async function main(): Promise<void> {
  log(`started (poll ${pollMs}ms${once ? ", --once" : ""})`);
  while (!stopping) {
    try {
      const outcome = await runOnce(workerId, providers);
      if (outcome) {
        log(
          `order ${outcome.orderId} -> ${outcome.status} ` +
            `(${outcome.provisioned} provisioned now, ${outcome.failed} failed)`,
        );
        continue;
      }
      if (once) break;
      await sleep(pollMs);
    } catch (err) {
      log(`error: ${err instanceof Error ? err.message : String(err)}`);
      if (once) {
        process.exitCode = 1;
        break;
      }
      await sleep(pollMs);
    }
  }
  log("stopped");
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
