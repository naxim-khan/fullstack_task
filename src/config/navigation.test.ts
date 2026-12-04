import { describe, expect, it } from "vitest";
import { breadcrumbsFor, navigationFor, type NavSection } from "./navigation";

const NAV: NavSection[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["ADMIN", "CUSTOMER"] }],
  },
  {
    title: "Admin",
    items: [{ label: "Audit", href: "/admin/audit", icon: "dashboard", roles: ["ADMIN"] }],
  },
];

describe("navigationFor", () => {
  it("gives admins every section", () => {
    expect(navigationFor("ADMIN", NAV).map((s) => s.title)).toEqual(["Overview", "Admin"]);
  });

  it("hides admin-only items from customers and drops the emptied section", () => {
    const nav = navigationFor("CUSTOMER", NAV);
    expect(nav.map((s) => s.title)).toEqual(["Overview"]);
    expect(nav.flatMap((s) => s.items.map((i) => i.href))).not.toContain("/admin/audit");
  });

  it("the real navigation: customers can order, admins see all orders but no order form", () => {
    const hrefs = (role: "ADMIN" | "CUSTOMER") =>
      navigationFor(role).flatMap((s) => s.items.map((i) => `${i.label} ${i.href}`));
    expect(hrefs("CUSTOMER")).toEqual(["Dashboard /dashboard", "My orders /orders", "New order /orders/new"]);
    expect(hrefs("ADMIN")).toEqual(["Dashboard /dashboard", "All orders /orders"]);
  });
});

describe("breadcrumbsFor", () => {
  it.each([
    ["/dashboard", ["Overview", "Dashboard"]],
    ["/orders", ["Orders"]],
    ["/orders/new", ["Orders", "New order"]],
    ["/orders/0f8fad5b-d9cb-469f-a165-70867728950e", ["Orders", "Order details"]],
    ["/orders/a/b", []],
    ["/nope", []],
  ])("%s → %j", (path, trail) => {
    expect(breadcrumbsFor(path)).toEqual(trail);
  });
});
