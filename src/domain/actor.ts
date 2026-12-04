import type { Role } from "@/generated/prisma/enums";

/** The authenticated caller, resolved from the session by the route layer, never from form input. */
export interface Actor {
  userId: string;
  role: Role;
}
