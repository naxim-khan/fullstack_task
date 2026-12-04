import { APP_NAME } from "@/config/app";
import { LogOutIcon } from "@/components/icons";
import { Badge, Container, SubmitButton } from "@/components/ui";
import type { SessionUser } from "@/server/services/auth-service";

/**
 * Compact app header: product name, signed-in identity and sign out. On narrow screens the
 * identity and sign-out wrap onto their own line instead of squeezing the product name.
 */
export function DashboardHeader({ user }: { user: Pick<SessionUser, "email" | "role"> }) {
  return (
    <header className="border-b border-border bg-surface">
      <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <p className="text-base font-semibold">{APP_NAME}</p>

        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <span className="sr-only">Signed in as </span>
            <span className="min-w-0 break-all text-ink-muted">{user.email}</span>
            <Badge>{user.role}</Badge>
          </p>
          <form method="post" action="/api/auth/logout">
            <SubmitButton variant="secondary" size="sm" leadingIcon={<LogOutIcon />} pendingText="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </Container>
    </header>
  );
}
