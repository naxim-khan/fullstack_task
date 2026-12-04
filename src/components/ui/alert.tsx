import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AlertCircleIcon, InfoIcon } from "@/components/icons";

type AlertTone = "error" | "info";

const tones: Record<AlertTone, { box: string; Icon: typeof AlertCircleIcon }> = {
  error: { box: "border-danger-border bg-danger-subtle text-danger", Icon: AlertCircleIcon },
  info: { box: "border-border bg-surface-muted text-ink", Icon: InfoIcon },
};

/**
 * A message for a whole form or page. Readable without color: it always has an icon, a written
 * title and a border. Errors use role="alert" so screen readers announce them.
 */
export function Alert({
  tone = "error",
  title,
  children,
  id,
  className,
}: {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
  id?: string;
  className?: string;
}) {
  const { box, Icon } = tones[tone];
  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-2 rounded-md border px-3 py-2 text-sm", box, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-0.5">
        <p className="font-semibold">{title}</p>
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
