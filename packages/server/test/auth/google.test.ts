import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Browser } from "#test/support/browser.ts";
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
