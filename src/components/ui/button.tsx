import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export type ButtonBaseProps = Omit<ComponentPropsWithRef<"button">, "type" | "children"> & {
  /** Required, so a button never submits a form by accident (the HTML default is "submit"). */
  type: "button" | "submit" | "reset";
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
  /** Text shown while loading, e.g. "Signing in…". Defaults to the normal text. */
  loadingText?: ReactNode;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
};

/** A text button, or an icon-only button, which must then have an accessible name. */
export type ButtonProps = ButtonBaseProps &
  ({ children: ReactNode } | { children?: undefined; "aria-label": string; leadingIcon: ReactNode });

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap " +
  "transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait " +
  "[&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-contrast enabled:hover:bg-accent-hover",
  secondary: "border border-border-strong bg-surface text-ink enabled:hover:bg-surface-muted",
  ghost: "text-ink enabled:hover:bg-surface-muted",
  danger: "bg-danger text-white enabled:hover:bg-danger-hover",
};

const sizes: Record<ButtonSize, { text: string; icon: string }> = {
  sm: { text: "h-8 px-3 text-sm", icon: "size-8" },
  md: { text: "h-10 px-4 text-base", icon: "size-10" },
};

/** Button classes, shared with <ButtonLink> so links that act as buttons look identical. */
export function buttonClassName({
  variant = "primary",
  size = "md",
  fullWidth = false,
  iconOnly = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconOnly?: boolean;
  className?: string;
}): string {
  return cn(base, variants[variant], iconOnly ? sizes[size].icon : sizes[size].text, fullWidth && "w-full", className);
}

/**
 * The app's only button. Presentational: no state, no effects, so it renders in Server
 * Components. For a submit button that shows progress, use <SubmitButton>.
 */
export function Button({
  type,
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  loadingText,
  leadingIcon,
  trailingIcon,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const iconOnly = children === undefined;
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName({ variant, size, fullWidth, iconOnly, className })}
      {...rest}
    >
      {loading ? <Spinner /> : leadingIcon}
      {loading && loadingText !== undefined ? loadingText : children}
      {!loading && trailingIcon}
    </button>
  );
}
