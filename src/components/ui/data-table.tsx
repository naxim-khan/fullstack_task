import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { EmptyState } from "./empty-state";
import { Skeleton } from "./skeleton";

export interface DataTableColumn<T> {
  /** Unique within the table. Used as the React key. */
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** "end" for numbers. */
  align?: "start" | "end";
  /** Hide the column below this breakpoint (the table also scrolls sideways on small screens). */
  hideBelow?: "sm" | "md" | "lg";
  className?: string;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  getRowKey: (row: T) => string;
  /** Screen-reader caption describing the table. */
  caption: string;
  title?: string;
  description?: ReactNode;
  /** Buttons or links shown at the right of the title. */
  actions?: ReactNode;
  /** Shown instead of the table when `rows` is empty. Defaults to a generic EmptyState. */
  empty?: ReactNode;
  /** Below the table: pagination, "View all" link, totals. */
  footer?: ReactNode;
  className?: string;
}

const hide: Record<NonNullable<DataTableColumn<unknown>["hideBelow"]>, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};

const cellClass = (column: Pick<DataTableColumn<unknown>, "align" | "hideBelow" | "className">) =>
  cn(
    "px-5 py-3 whitespace-nowrap",
    column.align === "end" ? "text-end tabular-nums" : "text-start",
    column.hideBelow && hide[column.hideBelow],
    column.className,
  );

/**
 * A presentational table on a white surface. Columns render cells with functions, so it is a
 * Server Component: pass already-authorized, already-loaded rows. Sorting, filters and
 * pagination belong to the page (URL search params), which passes the result in.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  caption,
  title,
  description,
  actions,
  empty,
  footer,
  className,
}: DataTableProps<T>) {
  return (
    <section aria-label={title ?? caption} className={cn("rounded-lg border border-border bg-surface", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex flex-col gap-0.5">
            {title && <h2 className="text-lg font-semibold">{title}</h2>}
            {description && <p className="text-sm text-ink-muted">{description}</p>}
          </div>
          {actions}
        </header>
      )}

      {rows.length === 0 ? (
        <div className="p-5">{empty ?? <EmptyState title="Nothing to show" />}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-surface-muted text-ink-muted">
              <tr>
                {columns.map((column) => (
                  <th key={column.id} scope="col" className={cn(cellClass(column), "font-medium")}>
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-surface-muted">
                  {columns.map((column) => (
                    <td key={column.id} className={cellClass(column)}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {footer && <div className="border-t border-border px-5 py-3 text-sm">{footer}</div>}
    </section>
  );
}

/** Placeholder with a data table's shape. */
export function DataTableSkeleton({ columns = 5, rows = 5 }: { columns?: number; rows?: number }) {
  return (
    <div aria-hidden="true" className="rounded-lg border border-border bg-surface">
      <div className="flex flex-col gap-2 border-b border-border px-5 py-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex flex-col divide-y divide-border">
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex gap-6 px-5 py-3.5">
            {Array.from({ length: columns }, (_, c) => (
              <Skeleton key={c} className={cn("h-4 flex-1", c >= 2 && "hidden sm:block")} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
