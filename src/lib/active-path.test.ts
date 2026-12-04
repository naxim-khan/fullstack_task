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

  it("exact links are not active on nested pages", () => {
    expect(isActivePath("/orders/new", "/orders", true)).toBe(false);
    expect(isActivePath("/orders", "/orders", true)).toBe(true);
  });
});
