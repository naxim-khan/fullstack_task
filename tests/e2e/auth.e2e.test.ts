import { readFile } from "node:fs/promises";
import { afterAll, describe, expect, inject, it } from "vitest";
import { prisma } from "@/server/db";
import { hashSessionToken } from "@/server/services/auth-service";

// The e2e server runs with APP_ORIGIN = baseUrl (see global-setup.ts).
const baseUrl = inject("baseUrl");
const serverLogPath = inject("serverLogPath");

/** Every session token issued during this file. The log check asserts none of them were printed. */
const issuedTokens: string[] = [];
const COOKIE = "mom_session";

// Seeded by prisma/seed.ts.
const ADMIN = { email: "admin@example.com", password: "admin123" };
const ALICE = { email: "alice@example.com", password: "customer123" };

afterAll(async () => {
  await prisma.$disconnect();
});

function get(path: string, cookie?: string) {
  return fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
}

interface PostOptions {
  body?: BodyInit;
  contentType?: string;
  cookie?: string;
  /** Origin header. Defaults to the app's own origin, as a browser sends on a same-origin POST. null omits it. */
  origin?: string | null;
  /** Referer header. Defaults to the page the form is on. null omits it. */
  referer?: string | null;
  headers?: Record<string, string>;
}

/** A POST the way a browser sends it from one of our pages, unless the options say otherwise. */
function post(path: string, opts: PostOptions = {}) {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.contentType) headers["content-type"] = opts.contentType;
  if (opts.cookie) headers.cookie = opts.cookie;
  const origin = opts.origin === undefined ? baseUrl : opts.origin;
  const referer = opts.referer === undefined ? `${baseUrl}/login` : opts.referer;
  if (origin !== null) headers.origin = origin;
  if (referer !== null) headers.referer = referer;
  return fetch(`${baseUrl}${path}`, { method: "POST", redirect: "manual", headers, body: opts.body });
}

const FORM = "application/x-www-form-urlencoded";
const credentials = (email: string, password: string) => new URLSearchParams({ email, password });

/** Submits the HTML login form the way a browser does (urlencoded, no JS, same origin). */
function postLoginForm(email: string, password: string, opts: PostOptions = {}) {
  return post("/api/auth/login", { contentType: FORM, body: credentials(email, password), ...opts });
}

function postLogout(cookie: string, opts: PostOptions = {}) {
  return post("/api/auth/logout", { cookie, referer: `${baseUrl}/dashboard`, ...opts });
}

function sessionSetCookie(res: Response): string | undefined {
  const setCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${COOKIE}=`));
  const token = setCookie?.split(";")[0]?.slice(`${COOKIE}=`.length);
  if (token) issuedTokens.push(token);
  return setCookie;
}

/** Logs in and returns the `name=value` pair to send back as a Cookie header. */
async function signIn(email: string, password: string): Promise<string> {
  const res = await postLoginForm(email, password);
  expect(res.status).toBe(303);
  const setCookie = sessionSetCookie(res);
  expect(setCookie).toBeDefined();
  return setCookie!.split(";")[0]!;
}

const location = (res: Response) => new URL(res.headers.get("location") ?? "", baseUrl).pathname;
const tokenOf = (cookie: string) => cookie.slice(`${COOKIE}=`.length);
const sessionExists = async (cookie: string) =>
  (await prisma.session.count({ where: { tokenHash: hashSessionToken(tokenOf(cookie)) } })) === 1;

async function expectForbidden(res: Response) {
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: { code: "FORBIDDEN", message: "Cross-site request rejected" } });
  expect(sessionSetCookie(res)).toBeUndefined();
}

describe("auth over HTTP (production build)", () => {
  it("signed-out access to the protected page redirects to /login", async () => {
    const res = await get("/dashboard");
    expect(res.status).toBe(307);
    expect(location(res)).toBe("/login");
  });

  it("an unknown or tampered session cookie is treated as signed out", async () => {
    const res = await get("/dashboard", `${COOKIE}=not-a-real-session-token`);
    expect(res.status).toBe(307);
    expect(location(res)).toBe("/login");
  });

  it("the login page renders a form that posts to the login route", async () => {
    const res = await get("/login");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('action="/api/auth/login"');
    expect(html).toContain('name="email"');
    expect(html).toContain('type="password"');
  });

  describe("UI accessibility contract (server-rendered HTML)", () => {
    const tag = (html: string, element: string, marker: string) =>
      html.match(new RegExp(`<${element}\\b[^>]*${marker}[^>]*>`, "i"))?.[0] ?? "";

    it("login: labeled fields with autocomplete, one submit button, no downloaded fonts", async () => {
      const html = await (await get("/login")).text();

      expect(html).toMatch(/<h1\b[^>]*>Sign in<\/h1>/);
      for (const [name, autocomplete] of [["email", "username"], ["password", "current-password"]]) {
        const input = tag(html, "input", `name="${name}"`);
        expect(input).toMatch(new RegExp(`id="${name}"`));
        expect(input).toMatch(new RegExp(`autocomplete="${autocomplete}"`, "i"));
        expect(input).toMatch(/required/);
        expect(html).toMatch(new RegExp(`<label\\b[^>]*for="${name}"`));
      }
      expect(tag(html, "button", 'type="submit"')).not.toBe("");
      expect(html).not.toMatch(/<button(?![^>]*type=)[^>]*>/); // every button declares its type
      expect(html).not.toMatch(/fonts\.googleapis|\.woff2/);
    });

    it("login error: announced, has a written title, and is linked to both fields", async () => {
      const html = await (await get("/login?error=invalid")).text();

      const alert = tag(html, "div", 'role="alert"');
      expect(alert).toMatch(/id="login-error"/);
      expect(html).toContain("Sign-in failed");
      for (const name of ["email", "password"]) {
        const input = tag(html, "input", `name="${name}"`);
        expect(input).toMatch(/aria-invalid="true"/);
        expect(input).toMatch(/aria-describedby="login-error"/);
      }
      // An unknown error code shows no alert.
      expect(await (await get("/login?error=bogus")).text()).not.toContain('role="alert"');
    });

    it("dashboard: one h1, the sign-out form uses a typed submit button", async () => {
      const cookie = await signIn(ALICE.email, ALICE.password);
      const html = await (await get("/dashboard", cookie)).text();

      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toMatch(/<form\b[^>]*action="\/api\/auth\/logout"[^>]*>\s*<button\b[^>]*type="submit"/);
      expect(html).toContain("Signed in as");
    });

    it.each([
      ["admin", ADMIN],
      ["customer", ALICE],
    ])("dashboard (%s): sidebar nav marks the current page, toaster is mounted", async (_label, creds) => {
      const cookie = await signIn(creds.email, creds.password);
      const html = await (await get("/dashboard", cookie)).text();

      expect(html).toMatch(/<nav\b[^>]*aria-label="Main"/);
      const link = tag(html, "a", 'href="/dashboard"');
      expect(link).toMatch(/aria-current="page"/);
      expect(html).toMatch(/<section\b[^>]*aria-label="Notifications/); // sonner's live region
    });

    it("the favicon is public: it loads for signed-out visitors", async () => {
      const res = await get("/icon.svg");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/image\/svg\+xml/);
    });

    it("dashboard: stat cards, recent orders table, and the saved sidebar collapse state", async () => {
      const cookie = await signIn(ADMIN.email, ADMIN.password);

      const expanded = await (await get("/dashboard", cookie)).text();
      for (const label of ["Total orders", "Active", "In progress", "Failed", "Recent orders"]) {
        expect(expanded).toContain(label);
      }
      expect(expanded).toMatch(/<dl\b[^>]*aria-label="Order summary"/);
      expect(expanded).toContain('data-collapsed="false"');

      const collapsed = await (await get("/dashboard", `${cookie}; mom_sidebar=collapsed`)).text();
      expect(collapsed).toContain('data-collapsed="true"');
    });

    it("sign-in and sign-out redirects carry a one-time notice; unknown notices are ignored", async () => {
      const login = await postLoginForm(ALICE.email, ALICE.password);
      expect(login.headers.get("location")).toMatch(/\/dashboard\?notice=signed-in$/);
      const cookie = sessionSetCookie(login)!.split(";")[0]!;

      const logout = await postLogout(cookie);
      expect(logout.headers.get("location")).toMatch(/\/login\?notice=signed-out$/);

      const known = await (await get("/login?notice=signed-out")).text();
      expect(known).toContain("You have been signed out.");
      const unknown = await (await get("/login?notice=%3Cscript%3Ealert(1)%3C%2Fscript%3E")).text();
      // Next's router data echoes the URL query (percent-encoded), so check what the page passed on:
      // FlashToast gets no notice, and the raw value never reaches the markup.
      expect(unknown).toContain('\\"notice\\":\\"$undefined\\"');
      expect(unknown).not.toContain("<script>alert(1)");
      expect(unknown).not.toContain("You have been signed out.");
    });
  });

  it.each([
    ["admin", ADMIN, "Admin", "ADMIN"],
    ["customer", ALICE, "Alice Customer", "CUSTOMER"],
  ])("%s logs in, gets an http-only cookie, and sees their user and role", async (_label, creds, name, role) => {
    const res = await postLoginForm(creds.email, creds.password);

    expect(res.status).toBe(303);
    expect(location(res)).toBe("/dashboard");
    const setCookie = sessionSetCookie(res) ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=lax/i);
    expect(setCookie).toMatch(/Secure/i); // production build
    expect(setCookie).toMatch(/Path=\//i);
    expect(setCookie).toMatch(/Expires=/i);

    const cookie = setCookie.split(";")[0]!;
    const page = await get("/dashboard", cookie);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain(name);
    expect(html).toContain(creds.email);
    expect(html).toContain(`>${role}<`);
    expect(html).not.toContain("password_hash");
  });

  it.each([
    ["wrong password", ALICE.email, "wrong-password"],
    ["unknown email", "nobody@example.com", "customer123"],
    ["empty password", ALICE.email, ""],
  ])("%s: redirected back to /login with an error and no session cookie", async (_label, email, password) => {
    const res = await postLoginForm(email, password);

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/login\?error=invalid$/);
    expect(sessionSetCookie(res)).toBeUndefined();

    const page = await get("/login?error=invalid");
    expect(await page.text()).toContain("Invalid email or password.");
  });

  it("JSON clients get the standard error body: 401 for bad credentials, 400 for bad input", async () => {
    const postJson = (body: unknown) =>
      post("/api/auth/login", { contentType: "application/json", body: JSON.stringify(body) });

    const bad = await postJson({ email: ALICE.email, password: "wrong" });
    expect(bad.status).toBe(401);
    expect(await bad.json()).toEqual({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
    });

    const invalid = await postJson({ email: "" });
    expect(invalid.status).toBe(400);
    const body = (await invalid.json()) as { error: { code: string; issues: { path: string }[] } };
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.issues.map((i) => i.path).sort()).toEqual(["email", "password"]);

    const ok = await postJson(ADMIN);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      user: { id: expect.any(String), email: ADMIN.email, name: "Admin", role: "ADMIN" },
    });
  });

  it("a signed-in user visiting /login is sent to /dashboard", async () => {
    const cookie = await signIn(ALICE.email, ALICE.password);
    const res = await get("/login", cookie);
    expect(res.status).toBe(307);
    expect(location(res)).toBe("/dashboard");
  });

  it("after logout the cookie is cleared, the session row is gone, and the old cookie no longer works", async () => {
    const cookie = await signIn(ALICE.email, ALICE.password);
    expect((await get("/dashboard", cookie)).status).toBe(200);
    expect(await sessionExists(cookie)).toBe(true);

    const res = await postLogout(cookie);

    expect(res.status).toBe(303);
    expect(location(res)).toBe("/login");
    const cleared = sessionSetCookie(res) ?? "";
    expect(cleared).toMatch(new RegExp(`^${COOKIE}=;`));
    expect(cleared).toMatch(/Max-Age=0/i);
    expect(await sessionExists(cookie)).toBe(false);

    // Replaying the old cookie (e.g. a copied cookie or another tab) is treated as signed out.
    const replay = await get("/dashboard", cookie);
    expect(replay.status).toBe(307);
    expect(location(replay)).toBe("/login");
  });

  it("logging out one session does not log out the same user's other sessions", async () => {
    const first = await signIn(ADMIN.email, ADMIN.password);
    const second = await signIn(ADMIN.email, ADMIN.password);

    expect((await postLogout(first)).status).toBe(303);

    expect((await get("/dashboard", first)).status).toBe(307);
    expect((await get("/dashboard", second)).status).toBe(200);
  });

  it("the root path sends a signed-out visitor to /login and a signed-in one to /dashboard", async () => {
    const signedOut = await get("/");
    expect(signedOut.status).toBe(307);
    expect(location(signedOut)).toBe("/login");

    const cookie = await signIn(ALICE.email, ALICE.password);
    const signedIn = await get("/", cookie);
    expect([307, 308]).toContain(signedIn.status);
    expect(location(signedIn)).toBe("/dashboard");
  });
});

describe("normal browser flow", () => {
  // The full header set a current browser sends when submitting our forms.
  const browser = (page: string) => ({
    origin: baseUrl,
    referer: `${baseUrl}${page}`,
    headers: {
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
      "user-agent": "Mozilla/5.0 (X11; Linux x86_64) e2e",
      accept: "text/html",
    },
  });

  it.each([
    ["admin", ADMIN],
    ["customer", ALICE],
  ])("%s: sign in from /login, see /dashboard, sign out from /dashboard", async (_label, creds) => {
    const loginRes = await postLoginForm(creds.email, creds.password, browser("/login"));
    expect(loginRes.status).toBe(303);
    expect(location(loginRes)).toBe("/dashboard");
    const cookie = sessionSetCookie(loginRes)!.split(";")[0]!;

    const dashboard = await get("/dashboard", cookie);
    expect(dashboard.status).toBe(200);
    expect(await dashboard.text()).toContain(creds.email);

    const logoutRes = await postLogout(cookie, browser("/dashboard"));
    expect(logoutRes.status).toBe(303);
    expect(location(logoutRes)).toBe("/login");
    expect(sessionSetCookie(logoutRes)).toMatch(/Max-Age=0/i);

    expect((await get("/dashboard", cookie)).status).toBe(307);
  });
});

describe("origin checks on login and logout (APP_ORIGIN)", () => {
  const appUrl = new URL(baseUrl);
  const otherPort = `${appUrl.protocol}//${appUrl.hostname}:${Number(appUrl.port) + 1}`;
  const otherScheme = `https://${appUrl.host}`;

  const allowed: [string, PostOptions][] = [
    ["Origin matches APP_ORIGIN", { origin: baseUrl, referer: null }],
    ["Origin absent, Referer origin matches", { origin: null, referer: `${baseUrl}/login?x=1` }],
  ];

  const rejected: [string, PostOptions][] = [
    ["no Origin and no Referer", { origin: null, referer: null }],
    [
      "mismatched Origin with a matching X-Forwarded-Host",
      { origin: "https://evil.example", referer: null, headers: { "x-forwarded-host": appUrl.host } },
    ],
    [
      "mismatched Origin with a matching Referer (Origin decides)",
      { origin: "https://evil.example", referer: `${baseUrl}/login` },
    ],
    ["Origin on another port of the same host", { origin: otherPort, referer: null }],
    ["Origin with another scheme", { origin: otherScheme, referer: null }],
    ['Origin "null"', { origin: "null", referer: `${baseUrl}/login` }],
    ["Origin absent, foreign Referer", { origin: null, referer: "https://evil.example/attack.html" }],
  ];

  describe("POST /api/auth/login", () => {
    it.each(allowed)("allows: %s", async (_label, opts) => {
      const res = await postLoginForm(ALICE.email, ALICE.password, opts);
      expect(res.status).toBe(303);
      expect(location(res)).toBe("/dashboard");
      const cookie = sessionSetCookie(res)!.split(";")[0]!;
      expect(await sessionExists(cookie)).toBe(true);
    });

    it.each(rejected)("rejects with 403, no cookie, no session: %s", async (_label, opts) => {
      const before = await prisma.session.count();
      await expectForbidden(await postLoginForm(ALICE.email, ALICE.password, opts));
      expect(await prisma.session.count()).toBe(before);
    });
  });

  describe("POST /api/auth/logout", () => {
    it.each(allowed)("allows: %s", async (_label, opts) => {
      const cookie = await signIn(ALICE.email, ALICE.password);
      const res = await postLogout(cookie, opts);
      expect(res.status).toBe(303);
      expect(location(res)).toBe("/login");
      expect(await sessionExists(cookie)).toBe(false);
    });

    it.each(rejected)("rejects with 403 and keeps the session: %s", async (_label, opts) => {
      const cookie = await signIn(ALICE.email, ALICE.password);
      await expectForbidden(await postLogout(cookie, opts));
      expect(await sessionExists(cookie)).toBe(true);
      expect((await get("/dashboard", cookie)).status).toBe(200);
    });
  });
});

describe("auth hardening (review fixes)", () => {
  it.each([
    ["text/plain", "text/plain", "email=a&password=b"],
    ["multipart without a boundary", "multipart/form-data", "garbage"],
  ])("a %s login body is rejected as invalid input, not a 500", async (_label, contentType, body) => {
    const res = await post("/api/auth/login", { contentType, body });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/login\?error=invalid$/);
  });

  it("malformed JSON gets a 400 VALIDATION_FAILED, not a 500", async () => {
    const res = await post("/api/auth/login", { contentType: "application/json", body: "{not json" });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("VALIDATION_FAILED");
  });

  it("logging in again while signed in rotates the session: the old cookie stops working", async () => {
    const oldCookie = await signIn(ALICE.email, ALICE.password);

    const res = await postLoginForm(ALICE.email, ALICE.password, { cookie: oldCookie });
    expect(res.status).toBe(303);
    const newCookie = sessionSetCookie(res)!.split(";")[0]!;

    expect(newCookie).not.toBe(oldCookie);
    expect((await get("/dashboard", oldCookie)).status).toBe(307);
    expect((await get("/dashboard", newCookie)).status).toBe(200);
  });

  // Keep this last: it inspects everything the server printed during the whole file.
  it("the server log contains no passwords, session tokens or token hashes, and no errors", async () => {
    // Give the server a moment to flush.
    await new Promise((r) => setTimeout(r, 200));
    const log = await readFile(serverLogPath, "utf8");

    expect(log).toContain("Ready"); // sanity: the capture works
    expect(issuedTokens.length).toBeGreaterThan(5);
    for (const secret of [ADMIN.password, ALICE.password, "wrong-password"]) {
      expect(log).not.toContain(secret);
    }
    for (const token of issuedTokens) {
      expect(log).not.toContain(token);
      expect(log).not.toContain(hashSessionToken(token));
    }
    expect(log).not.toMatch(/\bError\b|⨯/);
  });
});
