import type { MailboxStatus, OrderStatus, Provider } from "@/generated/prisma/enums";
import type { BadgeTone } from "@/components/ui/badge";

/** Display labels and tones for order enums. Data only; components read it. */
export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Pending", tone: "neutral" },
  PROVISIONING: { label: "Provisioning", tone: "info" },
  ACTIVE: { label: "Active", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
};

export const MAILBOX_STATUS_META: Record<MailboxStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Pending", tone: "neutral" },
  ACTIVE: { label: "Active", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
};

export const PROVIDER_LABELS: Record<Provider, string> = {
  GOOGLE: "Google Workspace",
  MICROSOFT: "Microsoft 365",
};

/** Provider choices for the order form. Values match what the order input schema accepts. */
export const PROVIDER_OPTIONS = [
  { value: "google", label: "Google Workspace", description: "Gmail mailboxes on your domain" },
  { value: "microsoft", label: "Microsoft 365", description: "Outlook mailboxes on your domain" },
] as const;

/** Filter choices for the order list ("" = any). Values match the list query schema. */
export const STATUS_FILTER_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "pending", label: "Pending" },
  { value: "provisioning", label: "Provisioning" },
  { value: "active", label: "Active" },
  { value: "failed", label: "Failed" },
] as const;

export const PROVIDER_FILTER_OPTIONS = [
  { value: "", label: "Any provider" },
  { value: "google", label: "Google Workspace" },
  { value: "microsoft", label: "Microsoft 365" },
] as const;
