import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard and scroll behaviour for an off-canvas drawer while it is open:
 * - moves focus into the drawer, and back to where it was when the drawer closes;
 * - Escape closes it;
 * - the page behind does not scroll.
 */
export function useDrawerBehavior(isOpen: boolean, close: () => void, panelRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus();
    };
  }, [isOpen, close, panelRef]);
}
