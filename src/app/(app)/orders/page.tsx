import { PlusIcon } from "@/components/icons";
import { PageHeader } from "@/components/layout";
import { ButtonLink } from "@/components/ui/button-link";
import { ErrorState } from "@/components/ui/error-state";
import { FlashToast } from "@/components/ui/flash-toast";
import { noticeFrom } from "@/config/notices";
import { ValidationError } from "@/domain/errors";
import { requireUser } from "@/server/auth/session";
import { listOrders, type OrderPage } from "@/server/services/order-service";
import { OrderFilters } from "./_components/order-filters";
import { OrdersTable } from "./_components/orders-table";

export const instant = false;

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const { cursor, status, provider, notice } = await searchParams;

  // The service scopes the list (customers: their own; admins: everyone), validates the cursor
  // and filters, and filters, sorts and limits in PostgreSQL. Invalid params are the only error
  // handled here; anything else goes to error.tsx.
  let page: OrderPage | null = null;
  try {
    page = await listOrders({ userId: user.id, role: user.role }, { cursor, status, provider });
  } catch (err) {
    if (!(err instanceof ValidationError)) throw err;
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? "All orders" : "My orders"}
        description={isAdmin ? "Every customer's orders, newest first." : "Track your mailbox orders."}
        actions={
          !isAdmin && (
            <ButtonLink href="/orders/new" variant="primary" leadingIcon={<PlusIcon />}>
              New order
            </ButtonLink>
          )
        }
      />
      {isAdmin && <OrderFilters filters={page?.filters ?? {}} />}
      {page ? (
        <OrdersTable page={page} isFirstPage={!cursor} showCustomer={isAdmin} />
      ) : (
        <ErrorState
          title="This link is invalid"
          description="The page link or filter is incomplete or out of date."
          action={<ButtonLink href="/orders">Go to the newest orders</ButtonLink>}
        />
      )}
      <FlashToast notice={noticeFrom(notice)} />
    </>
  );
}
