import type { OrderStatus } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_META } from "@/config/orders";

/** An order's status as text plus a tone dot. Shared by every order list and detail view. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { label, tone } = ORDER_STATUS_META[status];
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}
