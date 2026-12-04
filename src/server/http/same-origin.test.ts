import { describe, expect, it } from "vitest";
import { checkRequestOrigin, configuredAppOrigin, isSameOriginRequest } from "./same-origin";

const APP = "http://localhost:3000";
const check = (init: Record<string, string>) => checkRequestOrigin(new Headers(init), APP);

describe("checkRequestOrigin", () => {
  it.each([
    ["matching Origin", { origin: "http://localhost:3000" }, "origin"],
    ["matching Referer when Origin is absent", { referer: "http://localhost:3000/login?error=invalid" }, "referer"],
  ])("allows %s", (_label, headers, source) => {
    expect(check(headers)).toEqual({ ok: true, source });
  });

  it.each([
    ["no Origin and no Referer", {}, "missing"],
    ["no origin information, only Host", { host: "localhost:3000" }, "missing"],
    ["foreign Origin", { origin: "https://evil.example" }, "mismatch"],
    ["same host, different port", { origin: "http://localhost:4000" }, "mismatch"],
    ["same host and port, different scheme", { origin: "https://localhost:3000" }, "mismatch"],
    ["subdomain of the app", { origin: "http://evil.localhost:3000" }, "mismatch"],
    [
      "mismatched Origin with a matching X-Forwarded-Host",
      { origin: "https://evil.example", "x-forwarded-host": "localhost:3000", host: "localhost:3000" },
      "mismatch",
    ],
    [
      "mismatched Origin even when Referer matches (Origin decides, no fallback)",
      { origin: "https://evil.example", referer: "http://localhost:3000/login" },
      "mismatch",
    ],
    ['Origin "null" (sandboxed iframe) even when Referer matches', { origin: "null", referer: "http://localhost:3000/" }, "malformed"],
    ["empty Origin", { origin: "" }, "malformed"],
    ["foreign Referer when Origin is absent", { referer: "https://evil.example/page" }, "mismatch"],
    ["malformed Referer", { referer: "not a url" }, "malformed"],
    ["non-http Referer", { referer: "file:///tmp/x.html" }, "malformed"],
  ])("rejects %s", (_label, headers, reason) => {
    expect(check(headers)).toEqual({ ok: false, reason });
  });
});

describe("configuredAppOrigin", () => {
  it("normalizes to scheme://host[:port]", () => {
    expect(configuredAppOrigin({ APP_ORIGIN: "http://localhost:3000/" })).toBe("http://localhost:3000");
    expect(configuredAppOrigin({ APP_ORIGIN: " https://Orders.Example.com " })).toBe("https://orders.example.com");
    expect(configuredAppOrigin({ APP_ORIGIN: "https://orders.example.com:443" })).toBe("https://orders.example.com");
  });

  it("fails closed when missing or invalid", () => {
    expect(() => configuredAppOrigin({})).toThrow(/APP_ORIGIN is not set/);
    expect(() => configuredAppOrigin({ APP_ORIGIN: "localhost:3000" })).toThrow(/not a valid/);
    expect(() => configuredAppOrigin({ APP_ORIGIN: "ftp://localhost" })).toThrow(/not a valid/);
  });
});

describe("isSameOriginRequest", () => {
  it("compares against an explicit app origin", () => {
    expect(isSameOriginRequest(new Headers({ origin: APP }), APP)).toBe(true);
    expect(isSameOriginRequest(new Headers({}), APP)).toBe(false);
  });
});
