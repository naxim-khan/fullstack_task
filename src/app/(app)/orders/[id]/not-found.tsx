import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";

/** Also shown for someone else's order, on purpose: it must not reveal that the order exists. */
export default function OrderNotFound() {
  return (
    <EmptyState
      title="Order not found"
      description="It may not exist, or it belongs to another account."
      action={<ButtonLink href="/orders">Back to orders</ButtonLink>}
    />
  );
}
