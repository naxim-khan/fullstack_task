import { requireUser } from "@/server/auth/session";

// Protected: the user is resolved on the server before anything renders. Signed-out requests get
// an HTTP redirect to /login.
export const instant = false;

export default async function DashboardPage() {
  const user = await requireUser();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-4">
        <h1 className="text-xl font-semibold">Mailbox Order Manager</h1>
        <form method="post" action="/api/auth/logout">
          <button
            type="submit"
            className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100"
          >
            Sign out
          </button>
        </form>
      </header>

      <section className="mt-6 space-y-1" data-testid="signed-in-user">
        <p className="text-sm text-zinc-600">Signed in as</p>
        <p className="text-lg font-medium">{user.name}</p>
        <p className="text-sm">{user.email}</p>
        <p>
          <span className="inline-block rounded bg-zinc-100 px-2 py-0.5 text-xs font-semibold tracking-wide">
            {user.role}
          </span>
        </p>
      </section>
    </main>
  );
}
