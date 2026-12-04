import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { InboxIcon } from "@/components/icons";

/** Shown when a list or view has nothing to display. `action` is usually a <Button>. */
export function EmptyState({
  title,
  description,
  icon = <InboxIcon />,
  action,
  className,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong",
        "px-6 py-12 text-center",
        className,
      )}
    >
      <span className="text-ink-muted [&_svg]:size-8">{icon}</span>
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-ink">{title}</p>
        {description && <p className="text-sm text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
