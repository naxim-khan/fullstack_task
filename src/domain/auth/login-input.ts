import { z } from "zod";
import { ValidationError } from "@/domain/errors";

export const loginInputSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Email is required").max(254),
  password: z.string().min(1, "Password is required").max(200),
});

export type LoginInput = z.output<typeof loginInputSchema>;

export function parseLoginInput(raw: unknown): LoginInput {
  const result = loginInputSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}
