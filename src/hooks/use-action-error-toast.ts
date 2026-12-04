import { useEffect } from "react";
import { notify } from "@/lib/notify";

/**
 * Toasts a form-level error once per failed submission. `attempt` changes on every failed
 * submit, so the same message repeated after a retry is shown again. Field errors stay inline
 * and are not toasted.
 */
export function useActionErrorToast(formError: string | undefined, attempt: number): void {
  useEffect(() => {
    if (formError && attempt > 0) notify.error(formError, { id: `form-error:${attempt}` });
  }, [formError, attempt]);
}
