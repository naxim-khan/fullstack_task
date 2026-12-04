import { Alert, FormField, SubmitButton } from "@/components/ui";

const ERROR_ID = "login-error";

/**
 * The sign-in form. It posts natively to /api/auth/login, so it works before (and without)
 * JavaScript. The route handler does the authentication and redirects back here with
 * `?error=invalid` on failure.
 */
export function LoginForm({ errorMessage }: { errorMessage?: string }) {
  const invalid = errorMessage !== undefined;

  return (
    <form
      method="post"
      action="/api/auth/login"
      className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-6"
    >
      {invalid && (
        <Alert id={ERROR_ID} title="Sign-in failed">
          {errorMessage}
        </Alert>
      )}

      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        inputMode="email"
        spellCheck={false}
        required
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? ERROR_ID : undefined}
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? ERROR_ID : undefined}
      />

      <SubmitButton fullWidth pendingText="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}
