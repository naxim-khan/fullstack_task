import { ButtonLink } from "./button-link";

/**
 * Forward-only pagination for keyset (cursor) lists. "Newest" returns to the first page and
 * "Older" follows the server's next cursor. Links use rel="next"/"first" and work without JS.
 */
export function CursorPagination({
  summary,
  firstHref,
  nextHref,
  label = "Pagination",
}: {
  summary: string;
  /** Omit on the first page. */
  firstHref?: string;
  /** Omit on the last page. */
  nextHref?: string;
  label?: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-ink-muted">{summary}</p>
      <div className="flex gap-2">
        {firstHref && (
          <ButtonLink href={firstHref} rel="first" size="sm">
            Newest
          </ButtonLink>
        )}
        {nextHref && (
          <ButtonLink href={nextHref} rel="next" size="sm">
            Older
          </ButtonLink>
        )}
      </div>
    </nav>
  );
}
