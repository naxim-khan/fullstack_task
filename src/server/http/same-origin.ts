/**
 * CSRF guard for state-changing POSTs (login, logout, and later order actions).
 *
 * SameSite=Lax stops the browser from sending our cookie on a cross-site POST. It does not stop
 * the POST itself, so without this check a cross-site form could log a victim in as the attacker
 * (login CSRF) or log them out.
 *
 * Rule: the request's origin must equal the configured APP_ORIGIN exactly (scheme, host and port).
 *  1. If an Origin header is present, it alone decides. "null", empty or malformed values fail,
 *     with no fallback.
 *  2. Only if Origin is absent, the origin of the Referer header is used.
 *  3. If neither is present, the request is rejected.
 * Host and X-Forwarded-Host are never trusted: they describe where the request arrived, not where
 * it came from, and a proxy or client can set them.
 */

export type OriginCheck =
  | { ok: true; source: "origin" | "referer" }
  | { ok: false; reason: "missing" | "malformed" | "mismatch" };

/** APP_ORIGIN normalized to `scheme://host[:port]`. Throws if missing or invalid, so requests fail closed. */
export function configuredAppOrigin(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const raw = env.APP_ORIGIN?.trim();
  if (!raw) throw new Error("APP_ORIGIN is not set (see .env.example)");
  const origin = toOrigin(raw);
  if (!origin) throw new Error(`APP_ORIGIN is not a valid http(s) origin: "${raw}"`);
  return origin;
}

export function checkRequestOrigin(headers: Headers, appOrigin: string): OriginCheck {
  const originHeader = headers.get("origin");
  if (originHeader !== null) {
    const origin = toOrigin(originHeader);
    if (!origin) return { ok: false, reason: "malformed" };
    return origin === appOrigin ? { ok: true, source: "origin" } : { ok: false, reason: "mismatch" };
  }

  const refererHeader = headers.get("referer");
  if (refererHeader !== null) {
    const origin = toOrigin(refererHeader);
    if (!origin) return { ok: false, reason: "malformed" };
    return origin === appOrigin ? { ok: true, source: "referer" } : { ok: false, reason: "mismatch" };
  }

  return { ok: false, reason: "missing" };
}

export function isSameOriginRequest(headers: Headers, appOrigin: string = configuredAppOrigin()): boolean {
  return checkRequestOrigin(headers, appOrigin).ok;
}

/** `scheme://host[:port]` for http(s) URLs. null for anything else (including the literal "null"). */
function toOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}
