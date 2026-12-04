import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The app's one content width (`max-w-page`) with responsive side padding. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-page px-4 sm:px-6", className)}>{children}</div>;
}
