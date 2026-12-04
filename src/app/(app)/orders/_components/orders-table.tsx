import { PlusIcon } from "@/components/icons";
import { orderColumns } from "@/components/orders/order-columns";
import { ButtonLink } from "@/components/ui/button-link";
import { CursorPagination } from "@/components/ui/cursor-pagination";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ORDERS_PAGE_SIZE } from "@/domain/order/order-list";
import type { OrderPage } from "@/server/services/order-service";

/** One page of orders with keyset pagination links. */
export function OrdersTable({
  page,
  isFirstPage,
  showCustomer,
}: {
  page: OrderPage;
  isFirstPage: boolean;
  showCustomer: boolean;
}) {
  const empty = isFirstPage ? (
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
      title="No older orders"
      description="You have reached the end of the list."
      action={<ButtonLink href="/orders" size="sm">Back to newest</ButtonLink>}
    />
  );

  return (
    <DataTable
      title={showCustomer ? "All orders" : "Your orders"}
      description="Newest first."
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
            firstHref={isFirstPage ? undefined : "/orders"}
            nextHref={page.nextCursor ? `/orders?cursor=${encodeURIComponent(page.nextCursor)}` : undefined}
          />
        )
      }
    />
  );
}
