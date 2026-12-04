import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
}

/** A labeled native <select>. Native keyboard behaviour; all select props pass through. */
export function SelectField({
  name,
  id,
  label,
  options,
  className,
  ...select
}: Omit<ComponentPropsWithRef<"select">, "id" | "name" | "children"> & {
  name: string;
  id?: string;
  label: string;
  options: readonly SelectOption[];
}) {
  const selectId = id ?? name;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={selectId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        {...select}
        id={selectId}
        name={name}
        className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-ink disabled:bg-surface-muted"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
