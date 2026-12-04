import { createContext, useContext } from "react";
import type { Disclosure } from "./use-disclosure";

/** The id of the sidebar element, for the trigger buttons' aria-controls. */
export const SIDEBAR_ID = "app-sidebar";

export interface SidebarState {
  /** Off-canvas drawer below `lg`. */
  mobile: Disclosure;
  /** Icon-rail mode from `lg` up. */
  collapsed: boolean;
  toggleCollapsed: () => void;
}

/** Shared by the triggers, the sidebar frame and its links. Provided by <SidebarProvider>. */
export const SidebarContext = createContext<SidebarState | null>(null);

export function useSidebar(): SidebarState {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used inside <SidebarProvider>");
  return context;
}
