import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Skeleton } from "./skeleton";
import type { BadgeTone } from "./badge";

export type StatTone = BadgeTone;

const iconTones: Record<StatTone, string> = {
  neutral: "bg-surface-muted text-ink",
  info: "bg-accent-subtle text-accent",
  success: "bg-success-subtle text-success",
  warning: "bg-warning-subtle text-warning",
  danger: "bg-danger-subtle text-danger",
};

/** A responsive grid of stat cards: 1 column, 2 from `sm`, 4 from `xl`. Renders a <dl>. */
export function StatGrid({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return (
    <dl aria-label={label} className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {children}
    </dl>
  );
}

export interface StatCardProps {
  label: string;
  /** Pre-formatted value, e.g. formatNumber(n). */
  value: ReactNode;
  icon?: ReactNode;
  /** One short line of context under the value. */
  hint?: ReactNode;
  tone?: StatTone;
}

/** One metric. Use inside <StatGrid>: the label is a <dt>, the value and hint are <dd>s. */
export function StatCard({ label, value, icon, hint, tone = "neutral" }: StatCardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <dt className="text-sm font-medium text-ink-muted">{label}</dt>
        {icon && (
          <span
            aria-hidden="true"
            className={cn("flex size-9 shrink-0 items-center justify-center rounded-md [&_svg]:size-5", iconTones[tone])}
          >
            {icon}
          </span>
        )}
      </div>
      <dd className="text-3xl font-semibold text-ink tabular-nums">{value}</dd>
      {hint && <dd className="text-sm text-ink-muted">{hint}</dd>}
    </div>
  );
}

/** Placeholder with a stat card's shape. */
export function StatCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="size-9" />
      </div>
      <Skeleton className="h-8 w-16" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}
