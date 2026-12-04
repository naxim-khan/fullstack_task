import type { OrderStatus, Provider } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

/** Display labels and tones for order enums. Data only; components read it. */
export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Pending", tone: "neutral" },
  PROVISIONING: { label: "Provisioning", tone: "info" },
  ACTIVE: { label: "Active", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
};

export const PROVIDER_LABELS: Record<Provider, string> = {
  GOOGLE: "Google Workspace",
  MICROSOFT: "Microsoft 365",
};
