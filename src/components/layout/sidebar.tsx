import type { ComponentType } from "react";
import { LayoutDashboardIcon, ListIcon, LogOutIcon, PlusIcon, type IconProps } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SubmitButton } from "@/components/ui/submit-button";
import { APP_NAME } from "@/config/app";
import type { NavIcon, NavSection } from "@/config/navigation";
import { initials } from "@/lib/format";
import type { SessionUser } from "@/server/services/auth-service";
import { AppLogo } from "./app-logo";
import { SidebarLink } from "./sidebar-link";
import { SidebarCloseButton } from "./sidebar-triggers";

const ICONS: Record<NavIcon, ComponentType<IconProps>> = {
  dashboard: LayoutDashboardIcon,
  orders: ListIcon,
  "new-order": PlusIcon,
};

/** Hidden in the collapsed rail (desktop only; the mobile drawer always shows labels). */
const HIDE_WHEN_COLLAPSED = "lg:group-data-[collapsed=true]/shell:hidden";

/**
 * Sidebar content: brand, navigation and the signed-in user with sign out. Which links a role
 * sees is decided by `navigationFor()`; positioning and collapse live in <SidebarFrame>.
 */
export function Sidebar({
  sections,
  user,
  subtitle,
}: {
  sections: readonly NavSection[];
  user: Pick<SessionUser, "name" | "email" | "role">;
  subtitle: string;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden lg:group-data-[collapsed=true]/shell:overflow-visible">
      <div className="flex h-topbar shrink-0 items-center gap-3 border-b border-border px-3">
        <AppLogo />
        <div className={`flex min-w-0 flex-col ${HIDE_WHEN_COLLAPSED}`}>
          <span className="truncate text-sm font-semibold">{APP_NAME}</span>
          <span className="truncate text-xs text-ink-muted">{subtitle}</span>
        </div>
        <SidebarCloseButton />
      </div>

      <nav
        aria-label="Main"
        // The rail's tooltips sit outside the 56px column, so it must not clip while collapsed.
        className="flex flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto px-2 py-4 lg:group-data-[collapsed=true]/shell:overflow-visible"
      >
        {sections.map((section, index) => {
          const titleId = `nav-section-${index}`;
          return (
            <div key={section.title} className="flex flex-col gap-1">
              <p
                id={titleId}
                className={`px-2.5 pb-1 text-xs font-semibold tracking-wide text-ink-muted uppercase ${HIDE_WHEN_COLLAPSED}`}
              >
                {section.title}
              </p>
              <ul aria-labelledby={titleId} className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  return (
                    <li key={`${item.href}:${item.label}`}>
                      <SidebarLink href={item.href} except={item.except} icon={<Icon />} label={item.label} />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-3 border-t border-border p-3 lg:group-data-[collapsed=true]/shell:flex-col lg:group-data-[collapsed=true]/shell:px-2">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink"
        >
          {initials(user.name)}
        </span>
        <div className={`flex min-w-0 flex-1 flex-col ${HIDE_WHEN_COLLAPSED}`}>
          <span className="sr-only">Signed in as </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <Badge>{user.role}</Badge>
          </span>
          <span className="truncate text-xs text-ink-muted" title={user.email}>
            {user.email}
          </span>
        </div>
        <form method="post" action="/api/auth/logout">
          <SubmitButton variant="ghost" size="sm" className="px-2" leadingIcon={<LogOutIcon />} pendingText={<span className="sr-only">Signing out…</span>} title="Sign out">
            <span className="sr-only">Sign out</span>
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}

/** Placeholder with the sidebar's shape, for loading states. */
export function SidebarSkeleton({ items = 3 }: { items?: number }) {
  return (
    <div aria-hidden="true" className="flex h-full flex-col">
      <div className="flex h-topbar items-center gap-3 border-b border-border px-3">
        <Skeleton className="size-8" />
        <Skeleton className={`h-4 flex-1 ${HIDE_WHEN_COLLAPSED}`} />
      </div>
      <div className="flex flex-1 flex-col gap-2 px-2 py-4">
        <Skeleton className={`mx-2.5 mb-1 h-3 w-20 ${HIDE_WHEN_COLLAPSED}`} />
        {Array.from({ length: items }, (_, i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
      <div className="flex items-center gap-3 border-t border-border p-3">
        <Skeleton className="size-8 rounded-full" />
        <Skeleton className={`h-8 flex-1 ${HIDE_WHEN_COLLAPSED}`} />
      </div>
    </div>
  );
}
