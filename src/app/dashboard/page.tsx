import { AppShell, AppTopbar, PageHeader, Sidebar } from "@/components/layout";
import { FlashToast } from "@/components/ui/flash-toast";
import { navigationFor } from "@/config/navigation";
import { noticeFrom } from "@/config/notices";
import { requireUser } from "@/server/auth/session";
import { getDashboardOverview } from "@/server/services/dashboard-service";
import { getSidebarCollapsed } from "@/server/ui/sidebar-preference";
import { OrderStats } from "./_components/order-stats";
import { RecentOrdersTable } from "./_components/recent-orders-table";

// Protected: the user is resolved on the server before anything renders. Signed-out requests get
// an HTTP redirect to /login.
export const instant = false;

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const [overview, collapsed, { notice }] = await Promise.all([
    getDashboardOverview({ userId: user.id, role: user.role }),
    getSidebarCollapsed(),
    searchParams,
  ]);

  return (
    <AppShell
      defaultCollapsed={collapsed}
      sidebar={
        <Sidebar
          sections={navigationFor(user.role)}
          user={user}
          subtitle={isAdmin ? "Admin console" : "Customer portal"}
        />
      }
      topbar={<AppTopbar breadcrumbs={["Overview", "Dashboard"]} />}
    >
      <PageHeader
        title="Dashboard"
        description={isAdmin ? "Orders and provisioning across all customers." : "Your mailbox orders at a glance."}
      />
      <OrderStats stats={overview.stats} />
      <RecentOrdersTable orders={overview.recentOrders} showCustomer={isAdmin} />
      <FlashToast notice={noticeFrom(notice)} />
    </AppShell>
  );
}
