import { USERNAME_RULES_MESSAGE, USERNAME_TAKEN_MESSAGE } from "@wargaming/core/model/username.ts";
import { afterEach, describe, expect, it } from "vitest";
import { Browser } from "#test/support/browser.ts";
import { linkIn } from "#test/support/emails.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const PASSWORD = "correct horse battery";

let app: TestApp | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(): Promise<TestApp> {
  app = await startTestApp();
  return app;
}

/** A browser that has just confirmed `email`, so it is signed in without a username. */
async function confirmedBrowser(running: TestApp, email: string): Promise<Browser> {
  const browser = new Browser(running.url, running.publicUrl);
  await browser.signUp(email, PASSWORD);
  await running.settled();
  await browser.open(linkIn(running.emails.at(-1), running.publicUrl));
  return browser;
}

async function storedUsernames(running: TestApp): Promise<(string | null)[]> {
  const users = await running.db.selectFrom("users").select("username").orderBy("email").execute();
  return users.map(({ username }) => username);
}

describe("choosing a username", () => {
  it("[account.username-choose#first] a player who has just confirmed chooses Ana, and the session carries it", async () => {
    const running = await start();
    const ana = await confirmedBrowser(running, "ana@example.com");

    const response = await ana.setUsername("Ana");

    expect(response.status).toBe(200);
    expect(await ana.user()).toMatchObject({ email: "ana@example.com", username: "Ana" });
  });

  it("refuses a signed-out request, changing nothing", async () => {
    const running = await start();
    await confirmedBrowser(running, "ana@example.com");

    const response = await new Browser(running.url, running.publicUrl).setUsername("Ana");

    expect(response.status).toBe(401);
    expect(await storedUsernames(running)).toEqual([null]);
  });

  it("refuses a change of username from another site's page with 403, changing nothing", async () => {
    const running = await start();
    const ana = await confirmedBrowser(running, "ana@example.com");
    await ana.setUsername("Ana");
    const evil = new Browser(running.url, "https://evil.test");
    for (const [name, cookie] of ana.cookies) {
      evil.cookies.set(name, cookie);
    }

    const response = await evil.setUsername("Mallory");

    expect(response.status).toBe(403);
    expect(await ana.user()).toMatchObject({ username: "Ana" });
  });
});

describe("the username's rules on the server", () => {
  it.each(["Ana", "x_1-Y", "a".repeat(20)])(
    "[account.username-rules#format] allows %j",
    async (username) => {
      const running = await start();
      const browser = await confirmedBrowser(running, "ana@example.com");

      const response = await browser.setUsername(username);

      expect(response.status).toBe(200);
      expect(await browser.user()).toMatchObject({ username });
    },
  );

  it.each(["An", "a".repeat(21), "Ana P", "José", ""])(
    '[account.username-rules#format] refuses %j with "Use 3 to 20 letters, digits, _ or -"',
    async (username) => {
      const running = await start();
      const browser = await confirmedBrowser(running, "ana@example.com");

      const response = await browser.setUsername(username);

      expect(response.status).toBe(400);
      expect(await response.text()).toContain(USERNAME_RULES_MESSAGE);
      expect(await browser.user()).toMatchObject({ username: null });
    },
  );

  it('[account.username-rules#same] ANA is refused with "That username is taken" when Ana exists', async () => {
    const running = await start();
    const ana = await confirmedBrowser(running, "ana@example.com");
    await ana.setUsername("Ana");
    const other = await confirmedBrowser(running, "bo@example.com");

    const response = await other.setUsername("ANA");

    expect(response.status).toBe(409);
    expect(await response.text()).toContain(USERNAME_TAKEN_MESSAGE);
    expect(await storedUsernames(running)).toEqual(["Ana", null]);
  });

  it('[account.username-rules#race] of two players asking for Ana at once, exactly one gets it and the other is told "That username is taken"', async () => {
    const running = await start();
    const ana = await confirmedBrowser(running, "ana@example.com");
    const bo = await confirmedBrowser(running, "bo@example.com");

    const responses = await Promise.all([ana.setUsername("Ana"), bo.setUsername("Ana")]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const refused = responses.find(({ status }) => status === 409);
    expect(await refused?.text()).toContain(USERNAME_TAKEN_MESSAGE);
    expect((await storedUsernames(running)).sort()).toEqual(["Ana", null]);
  });
});

/** A confirmed player whose username is `username`, stored as is: the spec's `Bo` is shorter than the rules allow. */
async function player(running: TestApp, email: string, username: string): Promise<Browser> {
  const browser = await confirmedBrowser(running, email);
  await running.db.updateTable("users").set({ username }).where("email", "=", email).execute();
  return browser;
}

describe("changing the username", () => {
  it("[account.rename#frees] Ana saves Anabel, and then a player with no username gets ana", async () => {
    const running = await start();
    const ana = await player(running, "ana@example.com", "Ana");
    const other = await confirmedBrowser(running, "bo@example.com");

    expect((await ana.setUsername("Anabel")).status).toBe(200);
    const response = await other.setUsername("ana");

    expect(response.status).toBe(200);
    expect(await ana.user()).toMatchObject({ username: "Anabel" });
    expect(await other.user()).toMatchObject({ username: "ana" });
  });

  it("[account.rename#case] ana saves ANA, and their username is ANA", async () => {
    const running = await start();
    const ana = await player(running, "ana@example.com", "ana");

    const response = await ana.setUsername("ANA");

    expect(response.status).toBe(200);
    expect(await ana.user()).toMatchObject({ username: "ANA" });
  });

  it(`[account.rename#taken] Bo saving ana is told "${USERNAME_TAKEN_MESSAGE}", and is still Bo`, async () => {
    const running = await start();
    await player(running, "ana@example.com", "Ana");
    const bo = await player(running, "bo@example.com", "Bo");

    const response = await bo.setUsername("ana");

    expect(response.status).toBe(409);
    expect(await response.text()).toContain(USERNAME_TAKEN_MESSAGE);
    expect(await bo.user()).toMatchObject({ username: "Bo" });
  });

  it("no answer to a change of username holds another player's email address", async () => {
    const running = await start();
    await player(running, "ana@example.com", "Ana");
    const bo = await player(running, "bo@example.com", "Bo");

    const answers = await Promise.all(
      ["ana", "Bobby", "x"].map(async (username) => (await bo.setUsername(username)).text()),
    );

    expect(answers.join("\n")).not.toContain("ana@example.com");
  });
});
