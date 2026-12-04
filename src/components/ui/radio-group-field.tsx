import { AlertCircleIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

/**
 * A labeled group of radio cards: <fieldset> + <legend>, native radios (arrow keys move between
 * options), and a hint or error linked with aria-describedby. The checked card is marked by its
 * radio, a border and a tint, so not by color alone.
 */
export function RadioGroupField({
  name,
  legend,
  options,
  defaultValue,
  hint,
  error,
  required,
  className,
}: {
  name: string;
  legend: string;
  options: readonly RadioOption[];
  defaultValue?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
}) {
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <fieldset aria-describedby={describedBy} className={cn("flex flex-col gap-1.5", className)}>
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex items-start gap-3 rounded-md border bg-surface p-3 transition-colors",
              "has-[:checked]:border-accent has-[:checked]:bg-accent-subtle hover:bg-surface-muted",
              error ? "border-danger" : "border-border-strong",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === defaultValue}
              required={required}
              className="mt-1 size-4 shrink-0 accent-accent"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-ink">{option.label}</span>
              {option.description && <span className="text-sm text-ink-muted">{option.description}</span>}
            </span>
          </label>
        ))}
      </div>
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
    </fieldset>
  );
}
