import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Browser } from "#test/support/browser.ts";
import { linkIn } from "#test/support/emails.ts";
import {
  type FakeGoogle,
  GOOGLE_SETTINGS,
  type GoogleProfile,
  installFakeGoogle,
} from "#test/support/fake-google.ts";
import {
  comeBackFromGoogle,
  postGoogleConnect,
  postGoogleSignIn,
  startGoogleConnect,
  startGoogleSignIn,
} from "#test/support/google-sign-in.ts";
import { PASSWORD, playerBrowser } from "#test/support/players.ts";
import { everyRow } from "#test/support/rows.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

const ANA: GoogleProfile = {
  id: "google-id-ana",
  email: "Ana@Example.com",
  verified: true,
  name: "Ana Real",
  picture: "https://lh3.googleusercontent.com/a/ana-real-picture",
};

let app: TestApp | undefined;
let google: FakeGoogle;

beforeEach(() => {
  google = installFakeGoogle();
});

afterEach(async () => {
  vi.restoreAllMocks();
  google.restore();
  await app?.close();
  app = undefined;
});

async function start(options: TestAppOptions = {}): Promise<TestApp> {
  app = await startTestApp({ google: GOOGLE_SETTINGS, ...options });
  return app;
}

function browserOn(running: TestApp): Browser {
  return new Browser(running.url, running.publicUrl);
}

/** "Continue with Google" with `profile`: where the app sends the browser back. */
async function continueWithGoogle(browser: Browser, profile: GoogleProfile): Promise<string> {
  return comeBackFromGoogle(browser, await startGoogleSignIn(browser), profile);
}

/** A browser signed in as `Ana`, whose account was made with Google. */
async function anaWithGoogle(running: TestApp): Promise<Browser> {
  const browser = browserOn(running);
  expect(await continueWithGoogle(browser, ANA)).toBe("/");
  expect((await browser.setUsername("Ana")).status).toBe(200);
  return browser;
}

async function googleRows(running: TestApp) {
  return await running.db
    .selectFrom("accounts")
    .selectAll()
    .where("providerId", "=", "google")
    .execute();
}

const OTHER_PASSWORD = "another good password";
/** `/sign-in` with the message: any `error` but the cancellation (design §4). */
const GOOGLE_FAILED = /^\/sign-in\?error=(?!access_denied)/;

async function signsIn(running: TestApp, email: string, password: string): Promise<boolean> {
  const browser = browserOn(running);
  const response = await browser.signIn(email, password);
  return response.status === 200 && (await browser.user()) !== null;
}

async function passwordRows(running: TestApp) {
  return await running.db
    .selectFrom("accounts")
    .selectAll()
    .where("providerId", "=", "credential")
    .execute();
}

/** Sets `password` with the link `/forgot-password` emails. */
async function setPasswordByEmail(running: TestApp, email: string, password: string) {
  const browser = browserOn(running);
  await browser.requestPasswordReset(email);
  await running.settled();
  const link = await browser.open(linkIn(running.emails.at(-1), running.publicUrl));
  const token = new URL(link.headers.get("location") ?? "", running.publicUrl).searchParams.get(
    "token",
  );
  expect((await browser.resetPassword(token ?? "", password)).status).toBe(200);
}

/** Everything the server prints, Better Auth's own logger included. */
function captureConsole(): string[] {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
      lines.push(parts.map(String).join(" "));
    });
  }
  return lines;
}

describe("continuing with Google", () => {
  it("[account.google#new] makes a confirmed account with the address in lowercase, signs it in without a username, and sends no email", async () => {
    const running = await start();
    const browser = browserOn(running);

    const location = await continueWithGoogle(browser, ANA);
    await running.settled();

    expect(location).toBe("/");
    expect(await browser.user()).toMatchObject({
      email: "ana@example.com",
      emailVerified: true,
      username: null,
    });
    expect(running.emails).toEqual([]);
    expect((await browser.setUsername("Ana")).status).toBe(200);
    expect(await browser.user()).toMatchObject({ email: "ana@example.com", username: "Ana" });
  });

  it("[account.google#again] signs the same Google account in to the same account after signing out", async () => {
    const running = await start();
    const browser = await anaWithGoogle(running);
    expect((await browser.signOut()).status).toBe(200);
    expect(await browser.user()).toBeNull();

    const location = await continueWithGoogle(browser, ANA);

    expect(location).toBe("/");
    expect(await browser.user()).toMatchObject({ username: "Ana" });
  });

  it("[account.google#address-changed] signs in to the same account and keeps its address when the address changed at Google", async () => {
    const running = await start();
    await anaWithGoogle(running);
    const browser = browserOn(running);

    const location = await continueWithGoogle(browser, { ...ANA, email: "ana@new.example" });

    expect(location).toBe("/");
    expect(await browser.user()).toMatchObject({ username: "Ana", email: "ana@example.com" });
  });

  it("[account.google#picker] opens Google's page to pick an account, asking for openid, email and profile only", async () => {
    const running = await start();

    const atGoogle = await startGoogleSignIn(browserOn(running));

    expect(atGoogle.origin).toBe("https://accounts.google.com");
    expect(atGoogle.searchParams.get("prompt")).toBe("select_account");
    expect(atGoogle.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
  });

  it("[server.google#address] sends Google the client ID and the public address's callback, never the secret", async () => {
    const running = await start({ publicUrl: "https://wargames.example" });

    const atGoogle = await startGoogleSignIn(browserOn(running));

    expect(atGoogle.searchParams.get("client_id")).toBe(GOOGLE_SETTINGS.clientId);
    expect(atGoogle.searchParams.get("redirect_uri")).toBe(
      "https://wargames.example/api/auth/callback/google",
    );
    expect(atGoogle.href).not.toContain(GOOGLE_SETTINGS.clientSecret);
  });
});

describe("what is kept from Google", () => {
  it("[account.google-stored#rows] keeps Google's ID and no name, picture or token in any row or line of output, through signing up, signing in and connecting again", async () => {
    const output = captureConsole();
    const running = await start();
    const browser = await anaWithGoogle(running);
    await browser.signOut();
    expect(await continueWithGoogle(browser, ANA)).toBe("/");
    const reconnect = await startGoogleConnect(browser);
    expect(await comeBackFromGoogle(browser, reconnect, ANA)).toBe("/account");
    await running.settled();

    const rows = await everyRow(running);
    const printed = [...output, ...running.logs, ...running.warnings, ...running.errors].join("\n");
    expect(google.tokens).toHaveLength(9);
    for (const secret of [ANA.name, ANA.picture, ...google.tokens]) {
      expect(rows).not.toContain(secret);
      expect(printed).not.toContain(secret);
    }
    expect(await googleRows(running)).toEqual([
      expect.objectContaining({
        accountId: ANA.id,
        accessToken: null,
        refreshToken: null,
        idToken: null,
        scope: null,
      }),
    ]);
  });
});

describe("what Better Auth offers that we don't", () => {
  it("refuses Google sign-ins and connecting Google without the settings, and password sign-ins still work", async () => {
    const running = await start({ google: undefined });
    const browser = await playerBrowser(running, "ana@example.com", "Ana");

    const signIn = await postGoogleSignIn(browserOn(running));
    const connect = await postGoogleConnect(browser);

    expect(signIn.status).toBe(404);
    expect(connect.status).toBe(404);
    expect(await googleRows(running)).toEqual([]);
    const other = browserOn(running);
    expect((await other.signIn("ana@example.com", PASSWORD)).status).toBe(200);
    expect(await other.user()).toMatchObject({ username: "Ana" });
  });

  it("refuses /unlink-account", async () => {
    const running = await start();
    const browser = await anaWithGoogle(running);

    const response = await browser.post("/api/auth/unlink-account", { providerId: "google" });

    expect(response.status).toBe(404);
    expect(await googleRows(running)).toHaveLength(1);
  });

  it("refuses signing in or connecting with an ID token", async () => {
    const running = await start();
    const browser = await anaWithGoogle(running);
    const idToken = { token: "an-id-token-from-elsewhere" };

    const signIn = await browserOn(running).post("/api/auth/sign-in/social", {
      provider: "google",
      idToken,
    });
    const connect = await browser.post("/api/auth/link-social", { provider: "google", idToken });

    expect(signIn.status).toBe(404);
    expect(connect.status).toBe(404);
  });
});

describe("an address that has an account", () => {
  it("[account.google-match#both] connects Google to the confirmed account and keeps its username, password and other sessions", async () => {
    const running = await start();
    const passwordBrowser = await playerBrowser(running, "ana@example.com", "Ana");
    const browser = browserOn(running);

    const location = await continueWithGoogle(browser, ANA);

    expect(location).toBe("/");
    const ana = await passwordBrowser.user();
    expect(await browser.user()).toMatchObject({ id: ana?.id, username: "Ana" });
    expect(await googleRows(running)).toEqual([
      expect.objectContaining({ userId: ana?.id, accountId: ANA.id }),
    ]);
    expect(await passwordBrowser.user()).toMatchObject({ username: "Ana" });
    expect(await signsIn(running, "ana@example.com", PASSWORD)).toBe(true);
  });

  it("[account.google-match#race] keeps one connection when two sign-ins come back at once, and the next one signs in", async () => {
    const running = await start();
    const ana = await (await playerBrowser(running, "ana@example.com", "Ana")).user();
    const tabs = [browserOn(running), browserOn(running)];
    const started = await Promise.all(tabs.map((tab) => startGoogleSignIn(tab)));
    google.answerTogether(tabs.length);

    const locations = await Promise.all(
      tabs.map((tab, i) => comeBackFromGoogle(tab, started[i] as URL, ANA)),
    );

    expect(locations).toContain("/");
    expect(await googleRows(running)).toEqual([
      expect.objectContaining({ userId: ana?.id, accountId: ANA.id }),
    ]);
    const next = browserOn(running);
    expect(await continueWithGoogle(next, ANA)).toBe("/");
    expect(await next.user()).toMatchObject({ username: "Ana" });
  });

  it("[account.google-unconfirmed#takeover] confirms an account never confirmed, removes the password someone else typed, and signs the owner in without a username", async () => {
    const running = await start();
    await browserOn(running).signUp("ana@example.com", OTHER_PASSWORD);
    await running.settled();
    const browser = browserOn(running);

    const location = await continueWithGoogle(browser, ANA);

    expect(location).toBe("/");
    expect(await browser.user()).toMatchObject({
      email: "ana@example.com",
      emailVerified: true,
      username: null,
    });
    expect(await passwordRows(running)).toEqual([]);
    const other = browserOn(running);
    expect((await other.signIn("ana@example.com", OTHER_PASSWORD)).status).toBe(401);
    expect(await other.user()).toBeNull();
  });

  it("keeps the password of an account signed up with an email address and not confirmed yet", async () => {
    const running = await start();

    await browserOn(running).signUp("ana@example.com", PASSWORD);
    await running.settled();

    expect(await passwordRows(running)).toHaveLength(1);
  });
});

describe("an address Google hasn't verified", () => {
  it("[account.google-failed#unverified] refuses a new Google account with an unverified address, whether or not an account has it, and changes nothing", async () => {
    const running = await start();
    await playerBrowser(running, "ana@example.com", "Ana");
    const before = await everyRow(running);
    const browsers = [browserOn(running), browserOn(running)];

    const locations = [
      await continueWithGoogle(browsers[0] as Browser, { ...ANA, verified: false }),
      await continueWithGoogle(browsers[1] as Browser, {
        ...ANA,
        id: "google-id-bo",
        email: "bo@example.com",
        verified: false,
      }),
    ];

    expect(locations).toEqual([
      expect.stringMatching(GOOGLE_FAILED),
      expect.stringMatching(GOOGLE_FAILED),
    ]);
    for (const browser of browsers) {
      expect(await browser.user()).toBeNull();
    }
    expect(await everyRow(running)).toEqual(before);
  });

  it("still signs in a Google account already connected when Google says its address isn't verified", async () => {
    const running = await start();
    await anaWithGoogle(running);
    const browser = browserOn(running);

    const location = await continueWithGoogle(browser, { ...ANA, verified: false });

    expect(location).toBe("/");
    expect(await browser.user()).toMatchObject({ username: "Ana" });
  });
});

describe("an account without a password", () => {
  it("[account.google-password#set] refuses any password until one is set by email, then signs in both ways", async () => {
    const running = await start();
    await anaWithGoogle(running);
    const first = browserOn(running);
    expect((await first.signIn("ana@example.com", PASSWORD)).status).toBe(401);

    await setPasswordByEmail(running, "ana@example.com", PASSWORD);

    const second = browserOn(running);
    expect((await second.signIn("ana@example.com", PASSWORD)).status).toBe(200);
    expect(await second.user()).toMatchObject({ username: "Ana" });
    const third = browserOn(running);
    expect(await continueWithGoogle(third, ANA)).toBe("/");
    expect(await third.user()).toMatchObject({ username: "Ana" });
  });

  it('[account.google-password#sign-up] answers a sign-up with its address as any other, sends only "You already have an account", and the password doesn\'t sign in', async () => {
    const running = await start();
    await anaWithGoogle(running);

    const response = await browserOn(running).signUp("ana@example.com", OTHER_PASSWORD);
    await running.settled();

    expect(response.status).toBe(200);
    expect(running.emails.map(({ to, subject }) => ({ to, subject }))).toEqual([
      { to: "ana@example.com", subject: "You already have an account" },
    ]);
    expect(await signsIn(running, "ana@example.com", OTHER_PASSWORD)).toBe(false);
  });
});
