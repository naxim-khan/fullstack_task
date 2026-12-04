import type { ReactNode } from "react";
import { AlertTriangleIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

/** A failed page or section: icon, written title, explanation and a way out (retry or link). */
export function ErrorState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-danger-border bg-surface px-6 py-12 text-center",
        className,
      )}
    >
      <span className="text-danger [&_svg]:size-8">
        <AlertTriangleIcon />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-ink">{title}</p>
        {description && <p className="text-sm text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
