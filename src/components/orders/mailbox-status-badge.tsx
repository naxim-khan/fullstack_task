import type { MailboxStatus } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { MAILBOX_STATUS_META } from "@/config/orders";

export function MailboxStatusBadge({ status }: { status: MailboxStatus }) {
  const { label, tone } = MAILBOX_STATUS_META[status];
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}
