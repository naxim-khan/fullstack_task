import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout";
import { AuditTimeline } from "@/components/orders/audit-timeline";
import { MailboxesTable } from "@/components/orders/mailboxes-table";
import { OrderSummary } from "@/components/orders/order-summary";
import { ButtonLink } from "@/components/ui/button-link";
import { FlashToast } from "@/components/ui/flash-toast";
import { PROVIDER_LABELS } from "@/config/orders";
import { noticeFrom } from "@/config/notices";
import { NotFoundError } from "@/domain/errors";
import { shortId } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { getOrderDetail, type OrderDetail } from "@/server/services/order-service";
import { RetryOrderButton } from "./_components/retry-order-button";

export const instant = false;

/** One shared detail page. Customers can open only their own orders; admins any order. */
export default async function OrderDetailPage({ params, searchParams }: PageProps<"/orders/[id]">) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);

  let order: OrderDetail;
  try {
    order = await getOrderDetail({ userId: user.id, role: user.role }, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound(); // someone else's order looks exactly like a missing one
    throw err;
  }

  return (
    <>
      <div>
        <ButtonLink href="/orders" variant="ghost" size="sm" className="-ml-3">
          ← Back to orders
        </ButtonLink>
      </div>
      <PageHeader
        title={order.domain}
        description={`Order #${shortId(order.id)} · ${PROVIDER_LABELS[order.provider]}`}
        actions={isAdmin && order.status === "FAILED" && <RetryOrderButton orderId={order.id} />}
      />
      <OrderSummary order={order} showCustomer={isAdmin} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <MailboxesTable mailboxes={order.mailboxes} />
        <section aria-labelledby="history-heading" className="rounded-lg border border-border bg-surface">
          <h2 id="history-heading" className="border-b border-border px-5 py-4 text-lg font-semibold">
            History
          </h2>
          <div className="p-5">
            <AuditTimeline entries={order.auditEntries} />
          </div>
        </section>
      </div>
      <FlashToast notice={noticeFrom(notice)} />
    </>
  );
}
