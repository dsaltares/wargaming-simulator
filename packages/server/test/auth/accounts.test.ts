import { decodeJson } from "@wargaming/core/codec.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { escapeHtml, IGNORE_LINE } from "#/email/layout.ts";
import { Browser } from "#test/support/browser.ts";
import { advanceMinutes, fakeDate, goToDay } from "#test/support/clock.ts";
import { linkIn } from "#test/support/emails.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

const PASSWORD = "correct horse battery";
const SignUpAnswerSchema = z.object({
  token: z.null(),
  user: z.object({ email: z.string(), emailVerified: z.boolean() }),
});
const SESSION_COOKIE = "better-auth.session_token";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

async function start(options: TestAppOptions = {}): Promise<TestApp> {
  app = await startTestApp(options);
  return app;
}

function browserOn(running: TestApp): Browser {
  return new Browser(running.url, running.publicUrl);
}

/** Signs `email` up in `browser`, waits for its email, and returns the email's link. */
async function signUp(running: TestApp, browser: Browser, email: string): Promise<string> {
  const response = await browser.signUp(email, PASSWORD);
  expect(response.status).toBe(200);
  await running.settled();
  return linkIn(running.emails.at(-1), running.publicUrl);
}

/** A browser signed in to a confirmed account for `email`. */
async function confirmedBrowser(running: TestApp, email: string): Promise<Browser> {
  const browser = browserOn(running);
  await browser.open(await signUp(running, browser, email));
  return browser;
}

async function storedUser(running: TestApp, email: string) {
  return await running.db
    .selectFrom("users")
    .selectAll()
    .where("email", "=", email)
    .executeTakeFirst();
}

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** The token's last character with its top bit flipped: lower bits of a final base64url character can be padding. */
function withLastCharacterChanged(link: string): string {
  const last = BASE64URL.indexOf(link.at(-1) ?? "");
  return `${link.slice(0, -1)}${BASE64URL[last ^ 32]}`;
}

const subjects = (running: TestApp) => running.emails.map(({ to, subject }) => ({ to, subject }));

describe("signing up", () => {
  it("[account.sign-up#new] creates an unconfirmed account, emails its confirmation and starts no session", async () => {
    const running = await start();
    const browser = browserOn(running);

    const response = await browser.signUp("Ana@Example.com", PASSWORD);
    await running.settled();

    expect(response.status).toBe(200);
    expect(running.emails.map(({ to, subject }) => ({ to, subject }))).toEqual([
      { to: "ana@example.com", subject: "Confirm your email address" },
    ]);
    expect((await storedUser(running, "ana@example.com"))?.emailVerified).toBe(0);
    expect(browser.cookies.size).toBe(0);
    expect(await browser.user()).toBeNull();
  });

  it("[account.sign-up#invalid] refuses a password outside 12 to 128 characters, creating nothing and sending nothing", async () => {
    const running = await start();
    const browser = browserOn(running);

    const statuses: number[] = [];
    for (const password of ["a".repeat(11), "a".repeat(129)]) {
      statuses.push((await browser.signUp("ana@example.com", password)).status);
    }
    await running.settled();

    expect(statuses).toEqual([400, 400]);
    expect(await storedUser(running, "ana@example.com")).toBeUndefined();
    expect(running.emails).toEqual([]);
  });

  it("refuses a sign-up that sets the username", async () => {
    const running = await start();
    const browser = browserOn(running);

    const response = await browser.signUp("ana@example.com", PASSWORD, { username: "Ana" });
    await running.settled();

    expect(response.status).toBe(400);
    expect(await storedUser(running, "ana@example.com")).toBeUndefined();
    expect(running.emails).toEqual([]);
  });

  it("leaves unconfirmed a sign-up that says its address is confirmed", async () => {
    const running = await start();
    const browser = browserOn(running);

    await browser.signUp("ana@example.com", PASSWORD, { emailVerified: true });

    expect((await storedUser(running, "ana@example.com"))?.emailVerified).toBe(0);
  });

  it("[email.content#confirm] emails the same link in HTML and text, how long it works, and the ignore line", async () => {
    const running = await start({ publicUrl: "https://wargames.example" });

    await signUp(running, browserOn(running), "ana@example.com");

    const [email] = running.emails;
    const link = linkIn(email, "https://wargames.example");
    expect(link.startsWith("https://wargames.example/")).toBe(true);
    expect(email?.html).toContain(`href="${escapeHtml(link)}"`);
    expect(email?.text).toContain("1 hour");
    expect(email?.html).toContain("1 hour");
    expect(email?.text).toContain(IGNORE_LINE);
    expect(email?.html).toContain(escapeHtml(IGNORE_LINE));
  });

  it("ends the confirmation link with its token", async () => {
    const running = await start();

    const link = new URL(await signUp(running, browserOn(running), "ana@example.com"));

    expect([...link.searchParams.keys()].at(-1)).toBe("token");
    expect(link.href.endsWith(link.searchParams.get("token") ?? "")).toBe(true);
  });
});

describe("signing up with an address that has an account", () => {
  it("[account.taken#same-page] answers as for a new account, sends only the notice, and keeps the password", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    running.emails.length = 0;
    const someone = browserOn(running);

    const response = await someone.signUp("ana@example.com", "another good password");
    await running.settled();

    expect(response.status).toBe(200);
    expect(decodeJson(SignUpAnswerSchema, await response.text())).toEqual({
      ok: true,
      value: { token: null, user: { email: "ana@example.com", emailVerified: false } },
    });
    expect(subjects(running)).toEqual([
      { to: "ana@example.com", subject: "You already have an account" },
    ]);
    expect(someone.cookies.size).toBe(0);
    expect((await browserOn(running).signIn("ana@example.com", PASSWORD)).status).toBe(200);
    expect(
      (await browserOn(running).signIn("ana@example.com", "another good password")).status,
    ).toBe(401);
  });

  it("sends the notice to an address that isn't confirmed yet, and leaves it unconfirmed", async () => {
    const running = await start();
    await signUp(running, browserOn(running), "ana@example.com");
    running.emails.length = 0;

    const response = await browserOn(running).signUp("ana@example.com", "another good password");
    await running.settled();

    expect(response.status).toBe(200);
    expect(subjects(running)).toEqual([
      { to: "ana@example.com", subject: "You already have an account" },
    ]);
    expect((await storedUser(running, "ana@example.com"))?.emailVerified).toBe(0);
  });

  it("links the notice to /sign-in and /forgot-password", async () => {
    const running = await start({ publicUrl: "https://wargames.example" });
    await confirmedBrowser(running, "ana@example.com");

    await browserOn(running).signUp("ana@example.com", "another good password");
    await running.settled();

    const notice = running.emails.at(-1);
    expect(notice?.text).toContain("https://wargames.example/sign-in");
    expect(notice?.text).toContain("https://wargames.example/forgot-password");
  });
});

describe("sending the confirmation again", () => {
  it("[account.resend#again] sends a second confirmation whose link signs the browser in", async () => {
    const running = await start();
    const browser = browserOn(running);
    await signUp(running, browser, "ana@example.com");

    const response = await browser.sendConfirmationAgain("ana@example.com");
    await running.settled();
    const second = linkIn(running.emails.at(-1), running.publicUrl);
    await browser.open(second);

    expect(response.status).toBe(200);
    expect(subjects(running)).toEqual([
      { to: "ana@example.com", subject: "Confirm your email address" },
      { to: "ana@example.com", subject: "Confirm your email address" },
    ]);
    expect((await browser.user())?.email).toBe("ana@example.com");
  });

  it("[account.resend#confirmed] answers the same for a confirmed address, and sends nothing", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    const someone = browserOn(running);
    await someone.signUp("ana@example.com", "another good password");
    await running.settled();
    running.emails.length = 0;

    const response = await someone.sendConfirmationAgain("ana@example.com");
    await running.settled();

    expect(response.status).toBe(200);
    expect(running.emails).toEqual([]);
  });

  it("answers the same for an address without an account, and sends nothing", async () => {
    const running = await start();

    const response = await browserOn(running).sendConfirmationAgain("nobody@example.com");
    await running.settled();

    expect(response.status).toBe(200);
    expect(running.emails).toEqual([]);
  });
});

describe("confirming", () => {
  it("[account.confirm#link] confirms the address, signs the browser in and opens /username", async () => {
    const running = await start();
    const browser = browserOn(running);
    const link = await signUp(running, browser, "ana@example.com");

    const response = await browser.open(link);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/username");
    expect((await storedUser(running, "ana@example.com"))?.emailVerified).toBe(1);
    expect(await browser.user()).toMatchObject({
      email: "ana@example.com",
      emailVerified: true,
      username: null,
    });
  });

  it("[account.confirm#expired] sends a link opened after 61 minutes, and an altered one, to /username?error=, with no session", async () => {
    fakeDate();
    const running = await start();
    const browser = browserOn(running);
    const link = await signUp(running, browser, "ana@example.com");
    const altered = withLastCharacterChanged(link);

    const alteredResponse = await browser.open(altered);
    advanceMinutes(61);
    const expiredResponse = await browser.open(link);

    expect(alteredResponse.headers.get("location")).toMatch(/^\/username\?error=/);
    expect(expiredResponse.headers.get("location")).toMatch(/^\/username\?error=/);
    expect((await storedUser(running, "ana@example.com"))?.emailVerified).toBe(0);
    expect(browser.cookies.has(SESSION_COOKIE)).toBe(false);
    expect(await browser.user()).toBeNull();
  });

  it("[account.confirm#again] the link opened again 5 minutes later in another browser opens /username with no session there", async () => {
    fakeDate();
    const running = await start();
    const first = browserOn(running);
    const link = await signUp(running, first, "ana@example.com");
    await first.open(link);

    advanceMinutes(5);
    const other = browserOn(running);
    const response = await other.open(link);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/username");
    expect(other.cookies.has(SESSION_COOKIE)).toBe(false);
    expect(await other.user()).toBeNull();
  });
});

describe("signing in and out", () => {
  it("[account.sign-in#unconfirmed] refuses an unconfirmed address's right password apart from a wrong one, sending nothing", async () => {
    const running = await start();
    const browser = browserOn(running);
    await signUp(running, browser, "bo@example.com");
    running.emails.length = 0;

    const right = await browser.signIn("bo@example.com", PASSWORD);
    const wrong = await browser.signIn("bo@example.com", "a wrong password");
    await running.settled();

    expect(right.status).toBe(403);
    expect(wrong.status).toBe(401);
    expect(await browser.user()).toBeNull();
    expect(running.emails).toEqual([]);
  });

  it("signs a confirmed account in, and out again", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    const browser = browserOn(running);

    const signedIn = await browser.signIn("ANA@example.com", PASSWORD);
    const user = await browser.user();
    const signedOut = await browser.signOut();

    expect(signedIn.status).toBe(200);
    expect(user?.email).toBe("ana@example.com");
    expect(signedOut.status).toBe(200);
    expect(await browser.user()).toBeNull();
  });

  it("refuses a wrong password", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    const browser = browserOn(running);

    const response = await browser.signIn("ana@example.com", "a wrong password");

    expect(response.status).toBe(401);
    expect(await browser.user()).toBeNull();
  });

  it("[account.sign-out#one-browser] ends the first browser's session only, even with its old cookie put back", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    const first = browserOn(running);
    const second = browserOn(running);
    await first.signIn("ana@example.com", PASSWORD);
    await second.signIn("ana@example.com", PASSWORD);
    const oldCookie = first.cookies.get(SESSION_COOKIE);

    const signedOut = await first.signOut();
    const afterSignOut = await first.user();
    if (oldCookie !== undefined) {
      first.cookies.set(SESSION_COOKIE, oldCookie);
    }

    expect(signedOut.status).toBe(200);
    expect(oldCookie).toBeDefined();
    expect(afterSignOut).toBeNull();
    expect(await first.user()).toBeNull();
    expect((await second.user())?.email).toBe("ana@example.com");
  });
});

describe("the session cookie", () => {
  it("is the only cookie, HttpOnly, and not Secure on an http address", async () => {
    const running = await start();
    const browser = await confirmedBrowser(running, "ana@example.com");

    await browser.signIn("ana@example.com", PASSWORD);

    expect([...browser.cookies.keys()]).toEqual([SESSION_COOKIE]);
    const attributes = browser.cookies.get(SESSION_COOKIE)?.attributes;
    expect(attributes?.has("httponly")).toBe(true);
    expect(attributes?.has("secure")).toBe(false);
  });

  it("is Secure when the public address is https", async () => {
    const running = await start({ publicUrl: "https://wargames.example" });
    const browser = await confirmedBrowser(running, "ana@example.com");

    await browser.signIn("ana@example.com", PASSWORD);

    expect([...browser.cookies.keys()]).toEqual([`__Secure-${SESSION_COOKIE}`]);
    const attributes = browser.cookies.get(`__Secure-${SESSION_COOKIE}`)?.attributes;
    expect(attributes?.has("httponly")).toBe(true);
    expect(attributes?.has("secure")).toBe(true);
  });
});

describe("staying signed in", () => {
  it("[account.session#renewed] keeps a session used within 400 days, and ends one that wasn't", async () => {
    fakeDate();
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");
    const browser = browserOn(running);
    await browser.signIn("ana@example.com", PASSWORD);

    const signedIn: Record<number, boolean> = {};
    for (const day of [300, 600, 1001]) {
      goToDay(day);
      signedIn[day] = (await browser.user()) !== null;
    }

    expect(signedIn).toEqual({ 300: true, 600: true, 1001: false });
  });
});
