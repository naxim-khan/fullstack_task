import { describe, expect, it, vi } from "vitest";
import { reuseOrCreate, type ClientStore } from "./client-cache";

// Two evaluations of a generated client module produce two distinct classes.
function generateClientClass(models: string[]) {
  return class FakeClient {
    readonly models = models;
  };
}

describe("reuseOrCreate (dev client cache)", () => {
  it("reuses the same instance across hot reloads while the client class is unchanged", () => {
    const store: ClientStore<object> = new Map();
    const Client = generateClientClass(["user", "order"]);
    const create = vi.fn(() => new Client());

    const first = reuseOrCreate(store, Client, create);
    const second = reuseOrCreate(store, Client, create);

    expect(second).toBe(first);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("creates a fresh instance after the client is regenerated (the stale-client 500)", () => {
    const store: ClientStore<{ models: string[] }> = new Map();
    const Before = generateClientClass(["user", "order"]);
    const After = generateClientClass(["user", "order", "session"]); // after `prisma generate`

    const stale = reuseOrCreate(store, Before, () => new Before());
    const fresh = reuseOrCreate(store, After, () => new After());

    expect(fresh).not.toBe(stale);
    expect(fresh).toBeInstanceOf(After);
    expect(fresh.models).toContain("session");
  });
});
