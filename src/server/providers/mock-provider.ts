/**
 * Mocked Google and Microsoft providers: each call waits a few seconds and fails at random about
 * 20% of the time. Randomness and sleeping are injected, so tests can make every outcome
 * deterministic.
 */
import { randomUUID } from "node:crypto";
import type { Provider } from "@/generated/prisma/enums";
import type {
  MailboxProvider,
  ProviderRegistry,
  ProvisionRequest,
  ProvisionResult,
} from "./mailbox-provider";

export interface MockProviderOptions {
  /** Probability in [0, 1] that a call fails. */
  failureRate: number;
  minDelayMs: number;
  maxDelayMs: number;
  /** Returns a number in [0, 1). Defaults to Math.random. */
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const FAILURE_MESSAGES: Record<Provider, string> = {
  GOOGLE: "Google Workspace API: quota exceeded (mock)",
  MICROSOFT: "Microsoft Graph: tenant throttled (mock)",
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class MockMailboxProvider implements MailboxProvider {
  private readonly random: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    readonly name: Provider,
    private readonly options: MockProviderOptions,
  ) {
    if (options.failureRate < 0 || options.failureRate > 1) {
      throw new Error("failureRate must be between 0 and 1");
    }
    if (options.minDelayMs < 0 || options.maxDelayMs < options.minDelayMs) {
      throw new Error("Invalid delay range");
    }
    this.random = options.random ?? Math.random;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async provisionMailbox(request: ProvisionRequest): Promise<ProvisionResult> {
    const { minDelayMs, maxDelayMs, failureRate } = this.options;
    await this.sleep(Math.round(minDelayMs + this.random() * (maxDelayMs - minDelayMs)));

    if (this.random() < failureRate) {
      return { ok: false, error: `${FAILURE_MESSAGES[this.name]} for ${request.address}` };
    }
    return { ok: true, externalId: `${this.name.toLowerCase()}-${randomUUID()}` };
  }
}

/** Default registry for the worker process, configured from the environment. */
export function createMockProviders(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ProviderRegistry {
  const options: MockProviderOptions = {
    failureRate: numberFromEnv(env.PROVIDER_FAILURE_RATE, 0.2),
    minDelayMs: numberFromEnv(env.PROVIDER_MIN_DELAY_MS, 1000),
    maxDelayMs: numberFromEnv(env.PROVIDER_MAX_DELAY_MS, 3000),
  };
  return {
    GOOGLE: new MockMailboxProvider("GOOGLE", options),
    MICROSOFT: new MockMailboxProvider("MICROSOFT", options),
  };
}

function numberFromEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Expected a number, got "${value}"`);
  return n;
}
