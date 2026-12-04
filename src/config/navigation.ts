import type { Role } from "@/generated/prisma/enums";

/** Icon names the sidebar knows how to draw (see src/components/layout/sidebar.tsx). */
export type NavIcon = "dashboard";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  /** Roles that see this item. The server still authorizes every page; this only hides links. */
  roles: readonly Role[];
}

export interface NavSection {
  title: string;
  items: readonly NavItem[];
}

/**
 * The sidebar's navigation, for every role. Add a link here only when its page exists. Admin-only
 * pages (all orders, audit log) get `roles: ["ADMIN"]`.
 */
export const NAVIGATION: readonly NavSection[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["ADMIN", "CUSTOMER"] }],
  },
];

/** The sections and items a role may see. Sections left with no items are dropped. */
export function navigationFor(role: Role, navigation: readonly NavSection[] = NAVIGATION): NavSection[] {
  return navigation
    .map((section) => ({ ...section, items: section.items.filter((item) => item.roles.includes(role)) }))
    .filter((section) => section.items.length > 0);
}
