import { PageHeader } from "@/components/layout";
import { FlashToast } from "@/components/ui/flash-toast";
import { noticeFrom } from "@/config/notices";
import { requireUser } from "@/server/auth/session";
import { getDashboardOverview } from "@/server/services/dashboard-service";
import { OrderStats } from "./_components/order-stats";
import { RecentOrdersTable } from "./_components/recent-orders-table";

// Protected: the user is resolved on the server before anything renders. Signed-out requests get
// an HTTP redirect to /login. The frame (sidebar, top bar) comes from (app)/layout.tsx.
export const instant = false;

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const [overview, { notice }] = await Promise.all([
    getDashboardOverview({ userId: user.id, role: user.role }),
    searchParams,
  ]);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={isAdmin ? "Orders and provisioning across all customers." : "Your mailbox orders at a glance."}
      />
      <OrderStats stats={overview.stats} />
      <RecentOrdersTable orders={overview.recentOrders} showCustomer={isAdmin} />
      <FlashToast notice={noticeFrom(notice)} />
    </>
  );
}
