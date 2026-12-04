import { ButtonLink } from "./button-link";

/**
 * Pagination for keyset (cursor) lists: Newest, Previous and Next. The page passes ready-made
 * hrefs (with its filters kept); a missing href hides that link. Real links with rel
 * attributes, so they work without JS.
 */
export function CursorPagination({
  summary,
  firstHref,
  prevHref,
  nextHref,
  label = "Pagination",
}: {
  summary: string;
  /** Omit on the first page. */
  firstHref?: string;
  /** Omit on the first page. */
  prevHref?: string;
  /** Omit on the last page. */
  nextHref?: string;
  label?: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-ink-muted">{summary}</p>
      <div className="flex flex-wrap gap-2">
        {firstHref && (
          <ButtonLink href={firstHref} rel="first" size="sm" variant="ghost">
            Newest
          </ButtonLink>
        )}
        {prevHref && (
          <ButtonLink href={prevHref} rel="prev" size="sm">
            Previous
          </ButtonLink>
        )}
        {nextHref && (
          <ButtonLink href={nextHref} rel="next" size="sm">
            Next
          </ButtonLink>
        )}
      </div>
    </nav>
  );
}
