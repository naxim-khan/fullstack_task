import { useEffect, useState, type RefObject } from "react";
import { useFormStatus } from "react-dom";

/**
 * True while the button's form is submitting. Works for both kinds of form:
 * - React action forms (`<form action={serverAction}>`): `useFormStatus().pending`, which turns
 *   false again when the action returns (e.g. with field errors).
 * - Native forms (`<form method="post" action="/api/…">`): true from `submit` until the page is
 *   replaced, reset when Back restores the page from the bfcache. React prevents the default
 *   navigation of action forms, so the native flag is only set if, after dispatch, the event
 *   was not prevented (checked in a task, once every listener including React's has run).
 * A submit blocked by built-in validation never fires `submit`, so it never counts as pending.
 */
export function useFormPending(ref: RefObject<HTMLButtonElement | null>): boolean {
  const { pending: actionPending } = useFormStatus();
  const [nativePending, setNativePending] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSubmit = (event: SubmitEvent) => {
      timer = setTimeout(() => {
        if (!event.defaultPrevented) setNativePending(true);
      }, 0);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setNativePending(false);
    };

    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      clearTimeout(timer);
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [ref]);

  return actionPending || nativePending;
}
