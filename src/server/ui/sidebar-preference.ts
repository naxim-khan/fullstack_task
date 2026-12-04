import { cookies } from "next/headers";
import { parseSidebarCollapsed, SIDEBAR_COOKIE } from "@/config/sidebar";

/** Whether the signed-in user collapsed the desktop sidebar. A UI preference, not auth. */
export async function getSidebarCollapsed(): Promise<boolean> {
  return parseSidebarCollapsed((await cookies()).get(SIDEBAR_COOKIE)?.value);
}
