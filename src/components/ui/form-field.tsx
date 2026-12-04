import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";
import { AlertCircleIcon } from "@/components/icons";

export type FormFieldProps = Omit<ComponentPropsWithRef<"input">, "id" | "name"> & {
  name: string;
  /** Defaults to `name`. The label's `htmlFor` always points at it. */
  id?: string;
  label: string;
  /** Helper text under the input, linked with aria-describedby. */
  hint?: string;
  /** Field error under the input, linked with aria-describedby, with an icon and aria-invalid. */
  error?: string;
};

/** A labeled input. All native input props (type, autoComplete, required…) pass through. */
export function FormField({
  name,
  id,
  label,
  hint,
  error,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...input
}: FormFieldProps) {
  const inputId = id ?? name;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedByIds = [describedBy, hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        {...input}
        id={inputId}
        name={name}
        aria-invalid={error ? true : ariaInvalid}
        aria-describedby={describedByIds}
        className={
          "h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-ink " +
          "placeholder:text-ink-muted aria-invalid:border-danger disabled:bg-surface-muted"
        }
      />
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm text-danger">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
