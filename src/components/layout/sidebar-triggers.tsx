"use client";

import { MenuIcon, XIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { SIDEBAR_ID, useSidebar } from "@/hooks/use-sidebar";

/** Top bar button. Below `lg` it opens the drawer; from `lg` up it collapses or expands the rail. */
export function SidebarTrigger() {
  const { mobile, collapsed, toggleCollapsed } = useSidebar();
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="lg:hidden"
        aria-label="Open navigation"
        aria-controls={SIDEBAR_ID}
        aria-expanded={mobile.isOpen}
        leadingIcon={<MenuIcon />}
        onClick={mobile.open}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="hidden lg:inline-flex"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-controls={SIDEBAR_ID}
        aria-expanded={!collapsed}
        title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
        leadingIcon={<MenuIcon />}
        onClick={toggleCollapsed}
      />
    </>
  );
}

/** Closes the mobile drawer. Hidden from `lg` up. */
export function SidebarCloseButton() {
  const { mobile } = useSidebar();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="ml-auto lg:hidden"
      aria-label="Close navigation"
      leadingIcon={<XIcon />}
      onClick={mobile.close}
    />
  );
}
