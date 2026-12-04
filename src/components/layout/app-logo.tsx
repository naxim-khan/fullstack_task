import { MailIcon } from "@/components/icons";

/** The product mark: a mail glyph on the accent color. The same mark is the favicon (app/icon.svg). */
export function AppLogo() {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-contrast [&_svg]:size-4"
    >
      <MailIcon />
    </span>
  );
}
