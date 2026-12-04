import type { Role } from "@/generated/prisma/enums";

/** Icon names the sidebar knows how to draw (see src/components/layout/sidebar.tsx). */
export type NavIcon = "dashboard" | "orders" | "new-order";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  /** Roles that see this item. The server still authorizes every page; this only hides links. */
  roles: readonly Role[];
  /** Nested paths that belong to another item, e.g. /orders/new is not "My orders". */
  except?: readonly string[];
}

export interface NavSection {
  title: string;
  items: readonly NavItem[];
}

/** The sidebar's navigation. Add a link here only when its page exists. */
export const NAVIGATION: readonly NavSection[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["ADMIN", "CUSTOMER"] }],
  },
  {
    title: "Orders",
    items: [
      { label: "My orders", href: "/orders", icon: "orders", roles: ["CUSTOMER"], except: ["/orders/new"] },
      { label: "New order", href: "/orders/new", icon: "new-order", roles: ["CUSTOMER"] },
      { label: "All orders", href: "/orders", icon: "orders", roles: ["ADMIN"], except: ["/orders/new"] },
    ],
  },
];

/** The sections and items a role may see. Sections left with no items are dropped. */
export function navigationFor(role: Role, navigation: readonly NavSection[] = NAVIGATION): NavSection[] {
  return navigation
    .map((section) => ({ ...section, items: section.items.filter((item) => item.roles.includes(role)) }))
    .filter((section) => section.items.length > 0);
}

const BREADCRUMBS: Record<string, readonly string[]> = {
  "/dashboard": ["Overview", "Dashboard"],
  "/orders": ["Orders"],
  "/orders/new": ["Orders", "New order"],
};

/** The top bar's trail for a path. Unknown paths get an empty trail. */
export function breadcrumbsFor(pathname: string): readonly string[] {
  if (BREADCRUMBS[pathname]) return BREADCRUMBS[pathname];
  if (/^\/orders\/[^/]+$/.test(pathname)) return ["Orders", "Order details"];
  return [];
}
