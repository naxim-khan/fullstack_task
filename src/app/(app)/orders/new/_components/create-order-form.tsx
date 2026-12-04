"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button-link";
import { FormField } from "@/components/ui/form-field";
import { RadioGroupField } from "@/components/ui/radio-group-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PROVIDER_OPTIONS } from "@/config/orders";
import { MAX_MAILBOXES, MIN_MAILBOXES } from "@/domain/order/order-input";
import { useActionErrorToast } from "@/hooks/use-action-error-toast";
import type { CreateOrderFormState } from "@/server/forms/create-order-form";
import { createOrderAction } from "../actions";

const FORM_ERROR_ID = "create-order-error";

/**
 * The order form. Values are uncontrolled with `defaultValue` from the last server state, so
 * after a failed submit (and React's automatic form reset) the fields show what was entered.
 * The hidden idempotency key comes back unchanged with every failed state, so retries reuse it.
 */
export function CreateOrderForm({ initialState }: { initialState: CreateOrderFormState }) {
  const [state, formAction] = useActionState(createOrderAction, initialState);
  const { values, fieldErrors, formError } = state;
  useActionErrorToast(formError, state.attempt);

  return (
    <form
      action={formAction}
      aria-describedby={formError ? FORM_ERROR_ID : undefined}
      className="flex max-w-2xl flex-col gap-6 rounded-lg border border-border bg-surface p-5 sm:p-6"
    >
      {formError && (
        <Alert id={FORM_ERROR_ID} title="Order not placed">
          {formError}
        </Alert>
      )}

      <input type="hidden" name="idempotencyKey" value={values.idempotencyKey} />

      <FormField
        label="Domain"
        name="domain"
        defaultValue={values.domain}
        error={fieldErrors.domain}
        hint="Mailboxes are created as mailbox01@your-domain, mailbox02@your-domain, …"
        placeholder="example.com"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
      />

      <RadioGroupField
        name="provider"
        legend="Provider"
        options={PROVIDER_OPTIONS}
        defaultValue={values.provider}
        error={fieldErrors.provider}
        required
      />

      <FormField
        label="Number of mailboxes"
        name="mailboxCount"
        type="number"
        inputMode="numeric"
        min={MIN_MAILBOXES}
        max={MAX_MAILBOXES}
        step={1}
        defaultValue={values.mailboxCount}
        error={fieldErrors.mailboxCount}
        hint={`Between ${MIN_MAILBOXES} and ${MAX_MAILBOXES}.`}
        required
        className="max-w-48"
      />

      <div className="flex flex-wrap gap-3 border-t border-border pt-5">
        <SubmitButton pendingText="Placing order…">Place order</SubmitButton>
        <ButtonLink href="/orders">Cancel</ButtonLink>
      </div>
    </form>
  );
}
