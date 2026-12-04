"use client";

import { useRef, type ReactNode } from "react";
import { useFormPending } from "@/hooks/use-form-pending";
import { Button, type ButtonBaseProps } from "./button";

type SubmitButtonProps = Omit<ButtonBaseProps, "type" | "loading" | "loadingText" | "ref"> & {
  children: ReactNode;
  /** Text shown while the form submits, e.g. "Signing in…". */
  pendingText: ReactNode;
};

/**
 * A submit button for native `<form method="post" action="…">` forms and React action forms.
 * Before hydration it is a plain submit button. After hydration it shows progress and blocks a
 * double submit while the request is in flight.
 */
export function SubmitButton({ pendingText, ...props }: SubmitButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const pending = useFormPending(ref);
  return <Button {...props} ref={ref} type="submit" loading={pending} loadingText={pendingText} />;
}
