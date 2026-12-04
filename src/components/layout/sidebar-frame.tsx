"use client";

import { useRef, type ReactNode } from "react";
import { useDrawerBehavior } from "@/hooks/use-drawer-behavior";
import { SIDEBAR_ID, useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/cn";

/**
 * Positions the sidebar. From `lg` up it is fixed to the left edge, 256px wide or a 56px icon
 * rail, with an animated width. Below `lg` it is an off-canvas drawer with a backdrop. When
 * closed it is `invisible`, so it leaves the tab order and the accessibility tree.
 */
export function SidebarFrame({ children }: { children: ReactNode }) {
  const { mobile } = useSidebar();
  const panelRef = useRef<HTMLElement>(null);
  useDrawerBehavior(mobile.isOpen, mobile.close, panelRef);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={mobile.close}
        className={cn(
          "fixed inset-0 z-40 bg-ink/40 transition-opacity duration-200 motion-reduce:transition-none lg:hidden",
          mobile.isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        ref={panelRef}
        id={SIDEBAR_ID}
        aria-label="Sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-sidebar flex-col border-r border-border bg-surface",
          "transition-[translate,visibility,width] duration-200 ease-out motion-reduce:transition-none",
          "lg:visible lg:z-30 lg:translate-x-0 lg:group-data-[collapsed=true]/shell:w-sidebar-collapsed",
          mobile.isOpen ? "visible translate-x-0 shadow-lg" : "invisible -translate-x-full",
        )}
      >
        {children}
      </aside>
    </>
  );
}
