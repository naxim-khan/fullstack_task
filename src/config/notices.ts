/**
 * One-time notices shown as a toast after a redirect, e.g. `/login?notice=signed-out`. Route
 * handlers put the code in the URL; pages turn it into a message here. Unknown codes are ignored,
 * so a crafted URL cannot show arbitrary text.
 */
export type NoticeTone = "success" | "info";

export const NOTICE_PARAM = "notice";

export const NOTICES = {
  "signed-in": { tone: "success", message: "Signed in." },
  "signed-out": { tone: "info", message: "You have been signed out." },
  "order-created": { tone: "success", message: "Order placed. Provisioning starts shortly." },
  "order-exists": { tone: "info", message: "This order was already placed. Showing your orders." },
  "order-retried": { tone: "success", message: "Retry queued. The order is pending again." },
} as const satisfies Record<string, { tone: NoticeTone; message: string }>;

export type NoticeCode = keyof typeof NOTICES;
export type Notice = (typeof NOTICES)[NoticeCode];

export function noticeFrom(value: string | string[] | undefined): Notice | undefined {
  if (typeof value !== "string" || !Object.hasOwn(NOTICES, value)) return undefined;
  return NOTICES[value as NoticeCode];
}

/** `path?notice=code`, for redirects. */
export function withNotice(path: string, code: NoticeCode): string {
  return `${path}?${NOTICE_PARAM}=${code}`;
}
