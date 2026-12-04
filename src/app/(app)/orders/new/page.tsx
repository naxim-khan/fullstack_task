import { randomUUID } from "node:crypto";
import { PageHeader } from "@/components/layout";
import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/server/auth/session";
import { initialCreateOrderState } from "@/server/forms/create-order-form";
import { CreateOrderForm } from "./_components/create-order-form";

export const instant = false;

export default async function NewOrderPage() {
  const user = await requireUser();

  if (user.role !== "CUSTOMER") {
    return (
      <>
        <PageHeader title="New order" />
        <EmptyState
          title="Only customers place orders"
          description="Admins can review and retry orders, but orders are placed from a customer account."
          action={<ButtonLink href="/orders">View all orders</ButtonLink>}
        />
      </>
    );
  }

  // One key per rendered form, created after the session read (per request, never prerendered).
  // Failed submissions echo it back, so retries of this form reuse it.
  const initialState = initialCreateOrderState(randomUUID());

  return (
    <>
      <PageHeader title="New order" description="Order pre-warmed mailboxes on your domain." />
      <CreateOrderForm initialState={initialState} />
    </>
  );
}
