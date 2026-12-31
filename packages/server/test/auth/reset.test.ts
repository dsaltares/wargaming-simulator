import { decodeJson } from "@wargaming/core/codec.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { SendEmail } from "#/email/email.ts";
import { createResendEmail } from "#/email/resend-email.ts";
import { Browser } from "#test/support/browser.ts";
import { advanceMinutes, fakeDate } from "#test/support/clock.ts";
import { linkIn } from "#test/support/emails.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

const PASSWORD = "correct horse battery";
const NEW_PASSWORD = "another good password";
const INVALID_LINK = "/reset-password?error=INVALID_TOKEN";

const running: TestApp[] = [];

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(running.splice(0).map((app) => app.close()));
});

async function start(options: TestAppOptions = {}): Promise<TestApp> {
  const app = await startTestApp(options);
  running.push(app);
  return app;
}

function browserOn(app: TestApp): Browser {
  return new Browser(app.url, app.publicUrl);
}

/** Signs `email` up and, unless `confirm` is false, follows its confirmation link. */
async function createAccount(app: TestApp, email: string, confirm = true): Promise<void> {
  const browser = browserOn(app);
  await browser.signUp(email, PASSWORD);
  await app.settled();
  if (confirm) {
    await browser.open(linkIn(app.emails.at(-1), app.publicUrl));
  }
}

/** Asks for a reset of `email` and returns the link in its email. */
async function resetLinkFor(app: TestApp, email: string): Promise<string> {
  const before = app.emails.length;
  await browserOn(app).requestPasswordReset(email);
  await app.settled();
  expect(app.emails).toHaveLength(before + 1);
  return linkIn(app.emails.at(-1), app.publicUrl);
}

/** Opens a reset link, as a browser does, and returns where it leads. */
async function follow(browser: Browser, link: string): Promise<string> {
  const response = await browser.open(link);
  expect(response.status).toBe(302);
  const location = new URL(response.headers.get("location") ?? "", "http://any.invalid");
  return `${location.pathname}${location.search}`;
}

/** The token `/reset-password` is given when the link still works. */
async function tokenOf(browser: Browser, link: string): Promise<string> {
  const location = new URL(await follow(browser, link), "http://any.invalid");
  expect(location.pathname).toBe("/reset-password");
  return location.searchParams.get("token") ?? "";
}

async function signsIn(app: TestApp, email: string, password: string): Promise<boolean> {
  const browser = browserOn(app);
  const response = await browser.signIn(email, password);
  return response.status === 200 && (await browser.user()) !== null;
}

describe("asking for a password reset", () => {
  it("[account.forgot#known] emails ana@example.com one Reset your password", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const sentBefore = app.emails.length;

    const response = await browserOn(app).requestPasswordReset("ana@example.com");
    await app.settled();

    expect(response.status).toBe(200);
    expect(app.emails.slice(sentBefore).map(({ to, subject }) => ({ to, subject }))).toEqual([
      { to: "ana@example.com", subject: "Reset your password" },
    ]);
  });

  it("[account.forgot#unknown] answers nobody@example.com as it answers a known address, and sends nothing", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const sentBefore = app.emails.length;
    const browser = browserOn(app);

    const known = await browser.requestPasswordReset("ana@example.com");
    const unknown = await browser.requestPasswordReset("nobody@example.com");
    await app.settled();

    expect(unknown.status).toBe(known.status);
    expect(await unknown.text()).toBe(await known.text());
    expect(app.emails.slice(sentBefore).map(({ to }) => to)).toEqual(["ana@example.com"]);
  });

  it("answers before the email is sent, so the time taken doesn't tell whether the address has an account", async () => {
    const resetNeverSent: SendEmail = (email) =>
      email.subject === "Reset your password"
        ? new Promise(() => {})
        : Promise.resolve({ ok: true });
    const app = await start({ sendEmail: resetNeverSent });
    await createAccount(app, "ana@example.com", false);

    const response = await browserOn(app).requestPasswordReset("ana@example.com");

    expect(response.status).toBe(200);
  });

  it("leads the link to this app's /reset-password, with the token", async () => {
    const app = await start({ publicUrl: "https://wargames.example" });
    await createAccount(app, "ana@example.com");

    const link = await resetLinkFor(app, "ana@example.com");

    expect(link.startsWith("https://wargames.example/")).toBe(true);
    expect(await tokenOf(browserOn(app), link)).not.toBe("");
  });
});

describe("setting a new password", () => {
  it("[account.reset#set] replaces the password and signs out every browser, the one that reset included", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const other = browserOn(app);
    const resetting = browserOn(app);
    await other.signIn("ana@example.com", PASSWORD);
    await resetting.signIn("ana@example.com", PASSWORD);
    const token = await tokenOf(resetting, await resetLinkFor(app, "ana@example.com"));

    const response = await resetting.resetPassword(token, NEW_PASSWORD);

    expect(response.status).toBe(200);
    expect(await other.user()).toBeNull();
    expect(await resetting.user()).toBeNull();
    expect(await signsIn(app, "ana@example.com", PASSWORD)).toBe(false);
    expect(await signsIn(app, "ana@example.com", NEW_PASSWORD)).toBe(true);
  });

  it("[account.reset#used] refuses a link that already set a password, leaving the password unchanged", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const browser = browserOn(app);
    const link = await resetLinkFor(app, "ana@example.com");
    const token = await tokenOf(browser, link);
    await browser.resetPassword(token, NEW_PASSWORD);

    const reopened = await follow(browser, link);
    const reused = await browser.resetPassword(token, "a third good password");

    expect(reopened).toBe(INVALID_LINK);
    expect(reused.status).toBe(400);
    expect(await signsIn(app, "ana@example.com", NEW_PASSWORD)).toBe(true);
  });

  it("[account.reset#used] refuses a link sent 61 minutes ago, leaving the password unchanged", async () => {
    fakeDate();
    const app = await start();
    await createAccount(app, "ana@example.com");
    const browser = browserOn(app);
    const link = await resetLinkFor(app, "ana@example.com");
    const token = new URL(link).pathname.split("/").at(-1) ?? "";

    advanceMinutes(61);
    const reopened = await follow(browser, link);
    const reset = await browser.resetPassword(token, NEW_PASSWORD);

    expect(reopened).toBe(INVALID_LINK);
    expect(reset.status).toBe(400);
    expect(await signsIn(app, "ana@example.com", PASSWORD)).toBe(true);
  });

  it("refuses an altered and a missing token", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const browser = browserOn(app);
    const link = new URL(await resetLinkFor(app, "ana@example.com"));
    const token = link.pathname.split("/").at(-1) ?? "";
    const altered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    link.pathname = link.pathname.replace(token, altered);

    expect(await follow(browser, link.href)).toBe(INVALID_LINK);
    expect((await browser.resetPassword(altered, NEW_PASSWORD)).status).toBe(400);
    expect(
      (await browser.post("/api/auth/reset-password", { newPassword: NEW_PASSWORD })).status,
    ).toBe(400);
    expect(await signsIn(app, "ana@example.com", PASSWORD)).toBe(true);
  });

  it("refuses a new password shorter than 12 characters", async () => {
    const app = await start();
    await createAccount(app, "ana@example.com");
    const browser = browserOn(app);
    const token = await tokenOf(browser, await resetLinkFor(app, "ana@example.com"));

    const response = await browser.resetPassword(token, "x".repeat(11));

    expect(response.status).toBe(400);
    expect(await signsIn(app, "ana@example.com", PASSWORD)).toBe(true);
  });

  it("[account.reset#confirms] confirms an address that was never confirmed, so the new password signs in", async () => {
    const app = await start();
    await createAccount(app, "bo@example.com", false);
    const browser = browserOn(app);
    const token = await tokenOf(browser, await resetLinkFor(app, "bo@example.com"));

    await browser.resetPassword(token, NEW_PASSWORD);

    expect(await signsIn(app, "bo@example.com", NEW_PASSWORD)).toBe(true);
  });
});

const SignUpAnswerSchema = z.object({
  token: z.null(),
  user: z.object({ email: z.string(), emailVerified: z.boolean(), username: z.null() }),
});

/** A sign-up's and a reset request's answers, without the new account's ID and dates. */
async function answersOf(app: TestApp) {
  const browser = browserOn(app);
  const signUp = await browser.signUp("ana@example.com", PASSWORD);
  const reset = await browser.requestPasswordReset("ana@example.com");
  await app.settled();
  return {
    signUp: { status: signUp.status, body: decodeJson(SignUpAnswerSchema, await signUp.text()) },
    reset: { status: reset.status, body: await reset.text() },
  };
}

describe("when Resend refuses the emails", () => {
  it("[email.failure#refused] signing up and asking for a reset answer as when the emails are sent, and each logs 500 without a link", async () => {
    const errors: string[] = [];
    const refusing = createResendEmail({
      apiKey: "key1",
      from: "Wargaming Simulator <noreply@wargames.example>",
      logError: (message) => errors.push(message),
      fetch: () => Promise.resolve(new Response('{"message":"down"}', { status: 500 })),
    });
    const sent = await answersOf(await start());

    const refused = await answersOf(await start({ sendEmail: refusing }));

    expect(sent.signUp.body.ok).toBe(true);
    expect(refused).toEqual(sent);
    expect(errors).toHaveLength(2);
    for (const error of errors) {
      expect(error).toContain("500");
      expect(error).not.toMatch(/https?:\/\//);
    }
  });
});
