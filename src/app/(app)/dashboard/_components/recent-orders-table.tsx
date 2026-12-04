import { orderColumns } from "@/components/orders/order-columns";
import { ButtonLink } from "@/components/ui/button-link";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import type { OrderListItem } from "@/server/services/order-service";

/** The newest orders the viewer may see, with a link to the full list. */
export function RecentOrdersTable({ orders, showCustomer }: { orders: OrderListItem[]; showCustomer: boolean }) {
  return (
    <DataTable
      title="Recent orders"
      description={showCustomer ? "The newest orders from every customer." : "Your newest orders."}
      caption="Recent orders, newest first"
      columns={orderColumns({ showCustomer })}
      rows={orders}
      getRowKey={(o) => o.id}
      actions={
        orders.length > 0 && (
          <ButtonLink href="/orders" size="sm">
            View all
          </ButtonLink>
        )
      }
      empty={
        <EmptyState
          title="No orders yet"
          description={
            showCustomer ? "Orders appear here as soon as customers place them." : "Orders you place will appear here."
          }
          action={
            !showCustomer && (
              <ButtonLink href="/orders/new" variant="primary" size="sm">
                Place your first order
              </ButtonLink>
            )
          }
        />
      }
    />
  );
}
