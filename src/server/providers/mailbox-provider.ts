/**
 * Provider abstraction (Strategy). The worker depends only on this interface, never on a concrete
 * Google or Microsoft implementation.
 */
import type { Provider } from "@/generated/prisma/enums";

export interface ProvisionRequest {
  orderId: string;
  address: string;
}

export type ProvisionResult = { ok: true; externalId: string } | { ok: false; error: string };

export interface MailboxProvider {
  readonly name: Provider;
  /** Must not throw for an expected provider failure. Return `{ ok: false }` instead. */
  provisionMailbox(request: ProvisionRequest): Promise<ProvisionResult>;
}

export type ProviderRegistry = Readonly<Record<Provider, MailboxProvider>>;
