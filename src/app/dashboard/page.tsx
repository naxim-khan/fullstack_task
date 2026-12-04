import { Container } from "@/components/ui";
import { requireUser } from "@/server/auth/session";
import { AccountDetails } from "./_components/account-details";
import { DashboardHeader } from "./_components/dashboard-header";

// Protected: the user is resolved on the server before anything renders. Signed-out requests get
// an HTTP redirect to /login.
export const instant = false;

export default async function DashboardPage() {
  const user = await requireUser();

  return (
    <>
      <DashboardHeader user={user} />
      <main className="flex-1">
        <Container className="flex flex-col gap-8 py-8">
          <h1 className="text-2xl font-semibold sm:text-3xl">Dashboard</h1>
          <AccountDetails user={user} />
        </Container>
      </main>
    </>
  );
}
