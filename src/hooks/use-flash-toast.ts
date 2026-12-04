import { useEffect } from "react";
import { NOTICE_PARAM, type Notice } from "@/config/notices";
import { notify } from "@/lib/notify";

/**
 * Shows a one-time notice (from `?notice=…` after a redirect) as a toast, then removes the
 * parameter from the address bar, so a refresh or a shared link does not show it again.
 * The toast id de-duplicates the effect's second run in React Strict Mode.
 */
export function useFlashToast(notice: Notice | undefined): void {
  const tone = notice?.tone;
  const message = notice?.message;

  useEffect(() => {
    if (!tone || !message) return;
    notify[tone](message, { id: `notice:${message}` });

    const url = new URL(window.location.href);
    if (url.searchParams.has(NOTICE_PARAM)) {
      url.searchParams.delete(NOTICE_PARAM);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [tone, message]);
}
