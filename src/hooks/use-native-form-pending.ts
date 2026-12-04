import { useEffect, useState, type RefObject } from "react";

/**
 * True from the moment the button's native form submits until the page is replaced.
 *
 * For plain `<form method="post" action="/api/…">` forms. React's useFormStatus only tracks
 * forms whose `action` is a function. Resets when the browser restores the page from the
 * back/forward cache, so Back never shows a stuck spinner. A submit blocked by built-in
 * validation never fires `submit`, so it does not count as pending.
 */
export function useNativeFormPending(ref: RefObject<HTMLButtonElement | null>): boolean {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;

    const onSubmit = (event: SubmitEvent) => {
      if (!event.defaultPrevented) setPending(true);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };

    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [ref]);

  return pending;
}
