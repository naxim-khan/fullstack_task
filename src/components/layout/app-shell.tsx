import type { ReactNode } from "react";
import { SidebarFrame } from "./sidebar-frame";
import { SidebarProvider } from "./sidebar-provider";

/**
 * The signed-in frame: a sidebar fixed to the left, and a full-width column with the sticky top
 * bar and the page. The column's left padding follows the sidebar's width, with the same
 * animation.
 */
export function AppShell({
  sidebar,
  topbar,
  defaultCollapsed = false,
  children,
}: {
  sidebar: ReactNode;
  topbar: ReactNode;
  defaultCollapsed?: boolean;
  children: ReactNode;
}) {
  return (
    <SidebarProvider defaultCollapsed={defaultCollapsed}>
      <SidebarFrame>{sidebar}</SidebarFrame>
      <div className="flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none lg:pl-sidebar lg:group-data-[collapsed=true]/shell:pl-sidebar-collapsed">
        {topbar}
        <main className="flex flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </SidebarProvider>
  );
}
