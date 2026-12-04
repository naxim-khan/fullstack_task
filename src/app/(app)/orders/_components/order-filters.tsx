import { ButtonLink } from "@/components/ui/button-link";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PROVIDER_FILTER_OPTIONS, STATUS_FILTER_OPTIONS } from "@/config/orders";
import type { OrderFilters as Filters } from "@/domain/order/order-list";

/**
 * Status and provider filters. A plain GET form: it has no cursor field, so applying filters
 * always starts from the first page. Works without JS.
 */
export function OrderFilters({ filters }: { filters: Filters }) {
  const active = Boolean(filters.status || filters.provider);
  return (
    <form
      method="get"
      action="/orders"
      role="search"
      aria-label="Filter orders"
      className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <SelectField
        name="status"
        label="Status"
        options={STATUS_FILTER_OPTIONS}
        defaultValue={filters.status?.toLowerCase() ?? ""}
        className="w-full sm:w-48"
      />
      <SelectField
        name="provider"
        label="Provider"
        options={PROVIDER_FILTER_OPTIONS}
        defaultValue={filters.provider?.toLowerCase() ?? ""}
        className="w-full sm:w-56"
      />
      <div className="flex gap-2">
        <SubmitButton variant="secondary" pendingText="Applying…">
          Apply filters
        </SubmitButton>
        {active && (
          <ButtonLink href="/orders" variant="ghost">
            Clear
          </ButtonLink>
        )}
      </div>
    </form>
  );
}
