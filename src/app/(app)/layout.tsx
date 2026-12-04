import type { ReactNode } from "react";
import { AppShell, AppTopbar, Sidebar } from "@/components/layout";
import { navigationFor } from "@/config/navigation";
import { requireUser } from "@/server/auth/session";
import { getSidebarCollapsed } from "@/server/ui/sidebar-preference";

/**
 * The signed-in frame for every page in this group (dashboard, orders). It stays mounted while
 * navigating between them, so the sidebar and its collapse state never flash. Each page still
 * calls requireUser() itself: a layout is not a security boundary for its pages.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const [user, collapsed] = await Promise.all([requireUser(), getSidebarCollapsed()]);

  return (
    <AppShell
      defaultCollapsed={collapsed}
      sidebar={
        <Sidebar
          sections={navigationFor(user.role)}
          user={user}
          subtitle={user.role === "ADMIN" ? "Admin console" : "Customer portal"}
        />
      }
      topbar={<AppTopbar />}
    >
      {children}
    </AppShell>
  );
}
