"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionErrorToast } from "@/hooks/use-action-error-toast";
import { retryOrderAction } from "../actions";

/** Admin-only, FAILED-only (the page decides whether to render it; the server enforces it). */
export function RetryOrderButton({ orderId }: { orderId: string }) {
  const [state, formAction] = useActionState(retryOrderAction, { attempt: 0 });
  useActionErrorToast(state.error, state.attempt);

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <SubmitButton pendingText="Retrying…">Retry order</SubmitButton>
      {state.error && (
        <Alert title="Retry failed" className="max-w-sm">
          {state.error}
        </Alert>
      )}
    </form>
  );
}
