import { useCallback, useEffect, useState } from "react";
import { sidebarCookie } from "@/config/sidebar";

/**
 * Desktop collapse state. It starts from the server's cookie value (no flash on load), saves
 * changes to the cookie, and toggles with Ctrl/Cmd+B.
 */
export function useCollapsibleSidebar(initial: boolean) {
  const [collapsed, setCollapsed] = useState(initial);
  const toggleCollapsed = useCallback(() => setCollapsed((value) => !value), []);

  useEffect(() => {
    document.cookie = sidebarCookie(collapsed);
  }, [collapsed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleCollapsed]);

  return { collapsed, toggleCollapsed };
}
