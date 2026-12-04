"use client";

import type { Notice } from "@/config/notices";
import { useFlashToast } from "@/hooks/use-flash-toast";

/** Renders nothing. Shows the page's one-time notice as a toast (see useFlashToast). */
export function FlashToast({ notice }: { notice: Notice | undefined }) {
  useFlashToast(notice);
  return null;
}
