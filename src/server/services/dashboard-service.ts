/**
 * Read model for the dashboard. Authorization lives here: an admin sees every order, a customer
 * only their own (CLAUDE.md invariant 6). Pages call this and never query orders directly.
 */
import type { OrderStatus, PrismaClient, Provider } from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { countOrdersByStatus, listRecentOrders } from "@/server/repositories/order-repository";
import { prisma } from "@/server/db";

export const RECENT_ORDERS_DEFAULT = 10;
export const RECENT_ORDERS_MAX = 50;

export interface OrderStats {
  totalOrders: number;
  totalMailboxes: number;
  byStatus: Record<OrderStatus, number>;
}

export interface RecentOrder {
  id: string;
  domain: string;
  provider: Provider;
  mailboxCount: number;
  status: OrderStatus;
  attempts: number;
  createdAt: Date;
  customerEmail: string;
}

export interface DashboardOverview {
  /** "all" for admins, "own" for customers. */
  scope: "all" | "own";
  stats: OrderStats;
  recentOrders: RecentOrder[];
}

export async function getDashboardOverview(
  actor: Actor,
  options: { limit?: number } = {},
  db: PrismaClient = prisma,
): Promise<DashboardOverview> {
  const customerId = actor.role === "ADMIN" ? undefined : actor.userId;
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? RECENT_ORDERS_DEFAULT), 1), RECENT_ORDERS_MAX);

  const [groups, recent] = await Promise.all([
    countOrdersByStatus(db, customerId),
    listRecentOrders(db, customerId, limit),
  ]);

  const byStatus: Record<OrderStatus, number> = { PENDING: 0, PROVISIONING: 0, ACTIVE: 0, FAILED: 0 };
  let totalMailboxes = 0;
  for (const group of groups) {
    byStatus[group.status] = group._count._all;
    totalMailboxes += group._sum.mailboxCount ?? 0;
  }

  return {
    scope: customerId === undefined ? "all" : "own",
    stats: {
      totalOrders: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
      totalMailboxes,
      byStatus,
    },
    recentOrders: recent.map(({ customer, ...order }) => ({ ...order, customerEmail: customer.email })),
  };
}
