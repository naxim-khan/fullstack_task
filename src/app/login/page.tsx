import { redirect } from "next/navigation";
import { APP_NAME } from "@/config/app";
import { getCurrentUser } from "@/server/auth/session";
import { LoginForm } from "./_components/login-form";

// Reads the session cookie and searchParams on every request, so the page renders on the server
// per request and can issue a real HTTP redirect.
export const instant = false;

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Invalid email or password.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/dashboard");
  const { error } = await searchParams;
  const errorMessage = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-form flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-ink-muted">{APP_NAME}</p>
          <h1 className="text-2xl font-semibold sm:text-3xl">Sign in</h1>
        </div>
        <LoginForm errorMessage={errorMessage} />
      </div>
    </main>
  );
}
