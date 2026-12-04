import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "./button";

/**
 * Navigation that looks like a button ("New order", "Next page"). It stays a real link, so
 * open-in-new-tab and middle-click work. Use <Button> for actions, <ButtonLink> for navigation.
 */
export function ButtonLink({
  variant = "secondary",
  size = "md",
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link {...props} className={buttonClassName({ variant, size, className })}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  );
}
