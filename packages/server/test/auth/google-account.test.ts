import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Browser } from "#test/support/browser.ts";
import { fakeDate, goToDay } from "#test/support/clock.ts";
import {
  type FakeGoogle,
  GOOGLE_SETTINGS,
  type GoogleProfile,
  installFakeGoogle,
} from "#test/support/fake-google.ts";
import {
  comeBackFromGoogle,
  startGoogleConnect,
  startGoogleSignIn,
} from "#test/support/google-sign-in.ts";
import { dataOf } from "#test/support/lobby.ts";
import { PASSWORD, playerBrowser } from "#test/support/players.ts";
import { everyRow } from "#test/support/rows.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const ANA_EMAIL = "ana@example.com";
const ANA_GOOGLE: GoogleProfile = {
  id: "google-id-ana",
  email: "Ana@Example.com",
  verified: true,
  name: "Ana Real",
  picture: "https://lh3.googleusercontent.com/a/ana-real-picture",
};
const OTHER_GOOGLE: GoogleProfile = {
  ...ANA_GOOGLE,
  id: "google-id-ana-other",
  email: "ana@other.example",
};
const BO_GOOGLE: GoogleProfile = {
  ...ANA_GOOGLE,
  id: "google-id-bo",
  email: "bo@example.com",
  name: "Bo Real",
};

const SignInMethodsSchema = z.strictObject({ password: z.boolean(), google: z.boolean() });

let app: TestApp | undefined;
let google: FakeGoogle;

beforeEach(() => {
  google = installFakeGoogle();
});

afterEach(async () => {
  vi.useRealTimers();
  google.restore();
  await app?.close();
  app = undefined;
});

async function start(): Promise<TestApp> {
  app = await startTestApp({ google: GOOGLE_SETTINGS });
  return app;
}

function browserOn(running: TestApp): Browser {
  return new Browser(running.url, running.publicUrl);
}

/** `Ana`, with a password, signed in with it in a browser of her own. */
async function ana(running: TestApp): Promise<Browser> {
  await playerBrowser(running, ANA_EMAIL, "Ana");
  const browser = browserOn(running);
  expect((await browser.signIn(ANA_EMAIL, PASSWORD)).status).toBe(200);
  return browser;
}

/** "Continue with Google" with `profile`: where the app sends the browser back. */
async function continueWithGoogle(browser: Browser, profile: GoogleProfile): Promise<string> {
  return comeBackFromGoogle(browser, await startGoogleSignIn(browser), profile);
}

/** "Connect Google" on `/account` with `profile`: where the app sends the browser back. */
async function connectGoogle(browser: Browser, profile: GoogleProfile): Promise<string> {
  return comeBackFromGoogle(browser, await startGoogleConnect(browser), profile);
}

async function signInMethodsOf(browser: Browser) {
  return dataOf(await browser.signInMethods(), SignInMethodsSchema);
}

async function googleIdsOf(running: TestApp): Promise<string[]> {
  const rows = await running.db
    .selectFrom("accounts")
    .select("accountId")
    .where("providerId", "=", "google")
    .execute();
  return rows.map(({ accountId }) => accountId);
}

async function userIdOf(browser: Browser): Promise<string> {
  const user = await browser.user();
  if (user === null) {
    throw new Error("Not signed in");
  }
  return user.id;
}

describe("connecting Google", () => {
  it("[account.google-connect#connect] connects Ana@Example.com to Ana, signed in with a password 30 days ago, and Google then signs in as Ana", async () => {
    fakeDate();
    const running = await start();
    const browser = await ana(running);
    goToDay(30);

    const location = await connectGoogle(browser, ANA_GOOGLE);

    expect(location).toBe("/account");
    expect(await signInMethodsOf(browser)).toEqual({ password: true, google: true });
    const other = browserOn(running);
    expect(await continueWithGoogle(other, ANA_GOOGLE)).toBe("/");
    expect(await other.user()).toMatchObject({ username: "Ana" });
  });

  it("[account.google-connect#other-address] refuses a Google account with another address, and that Google account doesn't sign in as Ana", async () => {
    const running = await start();
    const browser = await ana(running);

    const location = await connectGoogle(browser, OTHER_GOOGLE);

    expect(location).toBe("/account?error=email_does_not_match");
    expect(await signInMethodsOf(browser)).toEqual({ password: true, google: false });
    expect(await googleIdsOf(running)).toEqual([]);
    const other = browserOn(running);
    await continueWithGoogle(other, OTHER_GOOGLE);
    expect(await other.user()).not.toMatchObject({ username: "Ana" });
  });

  it("[account.google-connect#taken] refuses Bob's Google account, whose address at Google is now Ana's, and it still signs in as Bob", async () => {
    const running = await start();
    const bo = browserOn(running);
    expect(await continueWithGoogle(bo, BO_GOOGLE)).toBe("/");
    expect((await bo.setUsername("Bob")).status).toBe(200);
    const browser = await ana(running);
    const taken = { ...BO_GOOGLE, email: ANA_EMAIL };

    const location = await connectGoogle(browser, taken);

    expect(location).toBe("/account?error=account_already_linked_to_different_user");
    expect(await signInMethodsOf(browser)).toEqual({ password: true, google: false });
    const other = browserOn(running);
    expect(await continueWithGoogle(other, taken)).toBe("/");
    expect(await other.user()).toMatchObject({ username: "Bob" });
  });
});

describe("disconnecting Google", () => {
  it("[account.google-disconnect#disconnect] disconnects Google from Ana, signed in 30 days ago, who stays signed in and whose password still signs in", async () => {
    fakeDate();
    const running = await start();
    const browser = await ana(running);
    expect(await connectGoogle(browser, ANA_GOOGLE)).toBe("/account");
    goToDay(30);

    const response = await browser.disconnectGoogle();

    expect(response.status).toBe(200);
    expect(await signInMethodsOf(browser)).toEqual({ password: true, google: false });
    expect(await browser.user()).toMatchObject({ username: "Ana" });
    expect((await browserOn(running).signIn(ANA_EMAIL, PASSWORD)).status).toBe(200);
    expect(await everyRow(running)).not.toContain(ANA_GOOGLE.id);
  });

  it("removes both Google rows of a player who has two", async () => {
    const running = await start();
    const browser = await ana(running);
    expect(await connectGoogle(browser, ANA_GOOGLE)).toBe("/account");
    const row = await running.db
      .selectFrom("accounts")
      .selectAll()
      .where("providerId", "=", "google")
      .executeTakeFirstOrThrow();
    await running.db
      .insertInto("accounts")
      .values({ ...row, id: "second-google-row", accountId: "google-id-ana-replaced" })
      .execute();
    expect(await googleIdsOf(running)).toHaveLength(2);

    expect((await browser.disconnectGoogle()).status).toBe(200);

    expect(await googleIdsOf(running)).toEqual([]);
  });

  it("[account.google-disconnect#only-way] refuses to disconnect Google from an account without a password, which Google still signs in to", async () => {
    const running = await start();
    const browser = browserOn(running);
    expect(await continueWithGoogle(browser, ANA_GOOGLE)).toBe("/");
    expect(await signInMethodsOf(browser)).toEqual({ password: false, google: true });

    const response = await browser.disconnectGoogle();

    expect(response.status).toBe(400);
    expect(await googleIdsOf(running)).toEqual([ANA_GOOGLE.id]);
    expect(await continueWithGoogle(browserOn(running), ANA_GOOGLE)).toBe("/");
  });

  it("refuses signed-out requests to both procedures", async () => {
    const running = await start();
    await ana(running);
    const signedOut = browserOn(running);

    const methods = await signedOut.signInMethods();
    const disconnect = await signedOut.disconnectGoogle();

    expect(methods.status).toBe(401);
    expect(disconnect.status).toBe(401);
  });
});

describe("deleting an account that uses Google", () => {
  it("[account.delete-all#google] leaves no row holding Google's ID, and Google then makes a new account that asks for a username", async () => {
    const running = await start();
    const browser = await ana(running);
    expect(await connectGoogle(browser, ANA_GOOGLE)).toBe("/account");
    const oldId = await userIdOf(browser);

    expect((await browser.deleteAccount("Ana")).status).toBe(200);

    expect(await everyRow(running)).not.toContain(ANA_GOOGLE.id);
    const again = browserOn(running);
    expect(await continueWithGoogle(again, ANA_GOOGLE)).toBe("/");
    expect(await again.user()).toMatchObject({ email: ANA_EMAIL, username: null });
    expect(await userIdOf(again)).not.toBe(oldId);
  });

  it("[account.delete-all#connecting] sends the answer from Google to /sign-in after the account was deleted, with no session and nothing left", async () => {
    const running = await start();
    const browser = await ana(running);
    const oldId = await userIdOf(browser);
    const atGoogle = await startGoogleConnect(browser);
    expect((await browser.deleteAccount("Ana")).status).toBe(200);

    const location = await comeBackFromGoogle(browser, atGoogle, ANA_GOOGLE);

    expect(new URL(location, running.publicUrl).pathname).toBe("/sign-in");
    expect(await browser.user()).toBeNull();
    const rows = await everyRow(running);
    expect(rows).not.toContain(oldId);
    expect(rows).not.toContain(ANA_GOOGLE.id);
    expect(await running.db.selectFrom("sessions").select("id").execute()).toEqual([]);
  });
});
