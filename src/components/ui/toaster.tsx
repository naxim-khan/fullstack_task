"use client";

import { Toaster as SonnerToaster } from "sonner";

/**
 * Mounted once, in the root layout. Colors, radius and type come from the tokens in
 * globals.css. Show toasts with `notify` from `@/lib/notify`, not with sonner directly.
 */
export function Toaster() {
  return <SonnerToaster theme="light" position="top-right" richColors closeButton duration={5000} />;
}
