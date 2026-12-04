"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/cn";
import { isActivePath } from "@/lib/active-path";

/**
 * A sidebar link. The current page has aria-current="page", a tinted background and bold text.
 * In the collapsed rail only the icon shows; the label stays for screen readers and appears as
 * a tooltip on hover or keyboard focus.
 */
export function SidebarLink({
  href,
  icon,
  label,
  except,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  except?: readonly string[];
}) {
  const active = isActivePath(usePathname(), href, except);
  const { mobile } = useSidebar();

  return (
    <Link
      href={href}
      onClick={mobile.close}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/link relative flex h-9 items-center gap-3 rounded-md px-2.5 text-sm transition-colors",
        "[&_svg]:size-4 [&_svg]:shrink-0",
        active
          ? "bg-accent-subtle font-semibold text-accent"
          : "font-medium text-ink-muted hover:bg-surface-muted hover:text-ink",
      )}
    >
      {icon}
      <span className="truncate lg:group-data-[collapsed=true]/shell:sr-only">{label}</span>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-full z-50 ml-3 hidden rounded-md bg-ink px-2 py-1 text-xs font-medium whitespace-nowrap text-white",
          "lg:group-data-[collapsed=true]/shell:group-hover/link:block lg:group-data-[collapsed=true]/shell:group-focus-visible/link:block",
        )}
      >
        {label}
      </span>
    </Link>
  );
}
