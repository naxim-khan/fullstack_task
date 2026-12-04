import { Badge } from "@/components/ui";
import type { SessionUser } from "@/server/services/auth-service";

/** The signed-in account. Label above value on mobile, side by side from `sm` up. */
export function AccountDetails({ user }: { user: Pick<SessionUser, "name" | "email" | "role"> }) {
  const rows = [
    { label: "Name", value: user.name },
    { label: "Email", value: <span className="break-all">{user.email}</span> },
    { label: "Role", value: <Badge>{user.role}</Badge> },
  ];

  return (
    <section aria-labelledby="account-heading" className="flex flex-col gap-3" data-testid="signed-in-user">
      <h2 id="account-heading" className="text-lg font-semibold">
        Account
      </h2>
      <dl className="flex flex-col gap-3">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="text-sm text-ink-muted sm:leading-6">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
