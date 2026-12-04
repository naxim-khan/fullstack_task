import { PlusIcon } from "@/components/icons";
import { orderColumns } from "@/components/orders/order-columns";
import { ButtonLink } from "@/components/ui/button-link";
import { CursorPagination } from "@/components/ui/cursor-pagination";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ORDER_STATUS_META, PROVIDER_LABELS } from "@/config/orders";
import { listOrdersSearch, ORDERS_PAGE_SIZE } from "@/domain/order/order-list";
import type { OrderPage } from "@/server/services/order-service";

/** One page of orders. Every pagination link keeps the active filters. */
export function OrdersTable({
  page,
  isFirstPage,
  showCustomer,
}: {
  page: OrderPage;
  isFirstPage: boolean;
  showCustomer: boolean;
}) {
  const { filters } = page;
  const filtered = Boolean(filters.status || filters.provider);
  const href = (cursor?: string | null) => `/orders${listOrdersSearch(filters, cursor)}`;
  const filterSummary = [
    filters.status && ORDER_STATUS_META[filters.status].label,
    filters.provider && PROVIDER_LABELS[filters.provider],
  ]
    .filter(Boolean)
    .join(" · ");

  const empty = filtered ? (
    <EmptyState
      title="No orders match these filters"
      description="Try another status or provider."
      action={<ButtonLink href="/orders" size="sm">Clear filters</ButtonLink>}
    />
  ) : isFirstPage ? (
    <EmptyState
      title="No orders yet"
      description={showCustomer ? "Orders appear here as soon as customers place them." : "Orders you place will appear here."}
      action={
        !showCustomer && (
          <ButtonLink href="/orders/new" variant="primary" size="sm" leadingIcon={<PlusIcon />}>
            Place your first order
          </ButtonLink>
        )
      }
    />
  ) : (
    <EmptyState
      title="No more orders"
      description="You have reached the end of the list."
      action={<ButtonLink href={href()} size="sm">Back to newest</ButtonLink>}
    />
  );

  return (
    <DataTable
      title={showCustomer ? "All orders" : "Your orders"}
      description={filtered ? `Filtered: ${filterSummary}. Newest first.` : "Newest first."}
      caption="Orders, newest first"
      columns={orderColumns({ showCustomer })}
      rows={page.orders}
      getRowKey={(o) => o.id}
      empty={empty}
      footer={
        (page.orders.length > 0 || !isFirstPage) && (
          <CursorPagination
            label="Orders pages"
            summary={`Showing ${page.orders.length} order${page.orders.length === 1 ? "" : "s"} (up to ${ORDERS_PAGE_SIZE} per page)`}
            firstHref={isFirstPage ? undefined : href()}
            prevHref={page.prevCursor ? href(page.prevCursor) : undefined}
            nextHref={page.nextCursor ? href(page.nextCursor) : undefined}
          />
        )
      }
    />
  );
}
