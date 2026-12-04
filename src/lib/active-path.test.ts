import { describe, expect, it } from "vitest";
import { isActivePath } from "./active-path";

describe("isActivePath", () => {
  it.each([
    ["/dashboard", "/dashboard", true],
    ["/admin/orders/123", "/admin/orders", true],
    ["/dashboard-old", "/dashboard", false], // prefix of a different segment
    ["/admin", "/admin/orders", false],
    ["/dashboard", "/", false],
    ["/", "/", true],
  ])("%s with link %s → %s", (pathname, href, expected) => {
    expect(isActivePath(pathname, href)).toBe(expected);
  });

  it("`except` hands nested paths to another link; other nested pages stay active", () => {
    expect(isActivePath("/orders/new", "/orders", ["/orders/new"])).toBe(false);
    expect(isActivePath("/orders", "/orders", ["/orders/new"])).toBe(true);
    expect(isActivePath("/orders/0f8fad5b", "/orders", ["/orders/new"])).toBe(true);
  });
});
