import { encodeJson } from "@wargaming/core/codec.ts";
import { WRONG_USERNAME_MESSAGE } from "@wargaming/core/model/username.ts";
import { sql } from "kysely";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { Browser } from "#test/support/browser.ts";
import { linkIn } from "#test/support/emails.ts";
import { confirmedBrowser, foreignPageOf, PASSWORD } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const ANA_EMAIL = "ana@example.com";
const INVALID_LINK = "/reset-password?error=INVALID_TOKEN";

let app: TestApp | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(): Promise<TestApp> {
  app = await startTestApp();
  return app;
}

/** `Ana`, confirmed and signed in with that username. */
async function ana(running: TestApp): Promise<Browser> {
  const browser = await confirmedBrowser(running, ANA_EMAIL);
  expect((await browser.setUsername("Ana")).status).toBe(200);
  return browser;
}

async function userIdOf(browser: Browser): Promise<string> {
  const user = await browser.user();
  if (user === null) {
    throw new Error("Not signed in");
  }
  return user.id;
}

async function userCount(running: TestApp): Promise<number> {
  const users = await running.db.selectFrom("users").select("id").execute();
  return users.length;
}

/** Every row of every table, whatever tables the migrations made, as text. */
async function everyRow(running: TestApp): Promise<string> {
  const tables = await sql<{ name: string }>`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
  `.execute(running.db);
  const rows = await Promise.all(
    tables.rows.map(
      async ({ name }) => (await sql`SELECT * FROM ${sql.table(name)}`.execute(running.db)).rows,
    ),
  );
  expect(tables.rows.map(({ name }) => name)).toEqual(
    expect.arrayContaining(["users", "sessions", "accounts", "verifications"]),
  );
  return encodeJson(z.unknown(), rows);
}

/** Opens a reset link and says where it leads. */
async function follow(browser: Browser, link: string): Promise<string> {
  const response = await browser.open(link);
  const location = new URL(response.headers.get("location") ?? "", "http://any.invalid");
  return `${location.pathname}${location.search}`;
}

describe("deleting the account", () => {
  it("[account.delete#server] refuses to delete Ana's account with the username Bo, and the account still exists", async () => {
    const running = await start();
    const player = await ana(running);

    const response = await player.deleteAccount("Bo");

    expect(response.status).toBe(400);
    expect(await response.text()).toContain(WRONG_USERNAME_MESSAGE);
    expect(await userCount(running)).toBe(1);
    expect(await player.user()).toMatchObject({ email: ANA_EMAIL, username: "Ana" });
  });

  it("[account.delete#server] refuses ana for Ana: the username must match case included", async () => {
    const running = await start();
    const player = await ana(running);

    const response = await player.deleteAccount("ana");

    expect(response.status).toBe(400);
    expect(await player.user()).toMatchObject({ username: "Ana" });
  });

  it("refuses a signed-out request, deleting nothing", async () => {
    const running = await start();
    await ana(running);

    const response = await new Browser(running.url, running.publicUrl).deleteAccount("Ana");

    expect(response.status).toBe(401);
    expect(await userCount(running)).toBe(1);
  });

  it("[account.delete#confirm] deletes the account with the exact username, and leaves this browser no session cookie", async () => {
    const running = await start();
    const player = await ana(running);

    const response = await player.deleteAccount("Ana");

    expect(response.status).toBe(200);
    expect(await userCount(running)).toBe(0);
    expect([...player.cookies.keys()].filter((name) => name.includes("session"))).toEqual([]);
    expect(await player.user()).toBeNull();
  });
});

describe("what deleting removes", () => {
  it("[account.delete-all#nothing-left] leaves no row holding the ID, address or username; signs out the second browser and breaks the reset link", async () => {
    const running = await start();
    const first = await ana(running);
    const second = new Browser(running.url, running.publicUrl);
    await second.signIn(ANA_EMAIL, PASSWORD);
    await second.requestPasswordReset(ANA_EMAIL);
    await running.settled();
    const resetLink = linkIn(running.emails.at(-1), running.publicUrl);
    const id = await userIdOf(first);
    expect(await everyRow(running)).toContain(id);

    expect((await first.deleteAccount("Ana")).status).toBe(200);

    const rows = await everyRow(running);
    expect(rows).not.toContain(id);
    expect(rows).not.toContain(ANA_EMAIL);
    expect(rows).not.toContain("Ana");
    expect(await second.user()).toBeNull();
    expect(await follow(second, resetLink)).toBe(INVALID_LINK);
  });

  it("[account.delete-all#again] signing up again with ana@example.com and choosing Ana gives a new account with that username", async () => {
    const running = await start();
    const first = await ana(running);
    const oldId = await userIdOf(first);
    await first.deleteAccount("Ana");

    const again = await ana(running);

    expect(await again.user()).toMatchObject({ email: ANA_EMAIL, username: "Ana" });
    expect(await userIdOf(again)).not.toBe(oldId);
  });
});

describe("requests from other sites", () => {
  it("[server.origin#foreign] signing out, changing the username and deleting from https://evil.test each get 403, and the player is still Ana", async () => {
    const running = await start();
    const player = await ana(running);
    const evil = foreignPageOf(running, player);

    const responses = await Promise.all([
      evil.signOut(),
      evil.setUsername("Mallory"),
      evil.deleteAccount("Ana"),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([403, 403, 403]);
    expect(await player.user()).toMatchObject({ email: ANA_EMAIL, username: "Ana" });
  });
});
