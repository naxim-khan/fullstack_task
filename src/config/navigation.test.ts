import { describe, expect, it } from "vitest";
import { navigationFor, type NavSection } from "./navigation";

const NAV: NavSection[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["ADMIN", "CUSTOMER"] }],
  },
  {
    title: "Admin",
    items: [{ label: "All orders", href: "/admin/orders", icon: "dashboard", roles: ["ADMIN"] }],
  },
];

describe("navigationFor", () => {
  it("gives admins every section", () => {
    expect(navigationFor("ADMIN", NAV).map((s) => s.title)).toEqual(["Overview", "Admin"]);
  });

  it("hides admin-only items from customers and drops the emptied section", () => {
    const nav = navigationFor("CUSTOMER", NAV);
    expect(nav.map((s) => s.title)).toEqual(["Overview"]);
    expect(nav.flatMap((s) => s.items.map((i) => i.href))).not.toContain("/admin/orders");
  });

  it("the real navigation only links to pages that exist", () => {
    const hrefs = navigationFor("ADMIN").flatMap((s) => s.items.map((i) => i.href));
    expect(hrefs).toEqual(["/dashboard"]);
  });
});
