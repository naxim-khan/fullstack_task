"use client";

import { useMemo, type ReactNode } from "react";
import { useCollapsibleSidebar } from "@/hooks/use-collapsible-sidebar";
import { useDisclosure } from "@/hooks/use-disclosure";
import { SidebarContext } from "@/hooks/use-sidebar";

/**
 * Holds the sidebar state and exposes it on the wrapper as `data-collapsed`. Layout classes then
 * react with the `group-data-[collapsed=true]/shell:` variant, without more client code.
 */
export function SidebarProvider({ defaultCollapsed, children }: { defaultCollapsed: boolean; children: ReactNode }) {
  const mobile = useDisclosure();
  const { collapsed, toggleCollapsed } = useCollapsibleSidebar(defaultCollapsed);
  const value = useMemo(() => ({ mobile, collapsed, toggleCollapsed }), [mobile, collapsed, toggleCollapsed]);

  return (
    <SidebarContext value={value}>
      <div data-collapsed={collapsed} className="group/shell flex flex-1">
        {children}
      </div>
    </SidebarContext>
  );
}
