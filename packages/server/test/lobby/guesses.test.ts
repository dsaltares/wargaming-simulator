import { afterEach, describe, expect, it, vi } from "vitest";
import { createPasswordGuesses } from "#/lobby/guesses.ts";
import type { Browser } from "#test/support/browser.ts";
import { advanceMinutes, fakeDate } from "#test/support/clock.ts";
import { createdGame, dataOf, GameViewSchema, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const GAME_PASSWORD = "swordfish";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

type Players = { ana: Browser; bo: Browser; cy: Browser };

/** Ana, Bo and Cy on a server that limits guesses as in production or not, with time faked. */
async function startWithPlayers(passwordGuesses: boolean): Promise<Players> {
  fakeDate();
  const running = await startTestApp({ passwordGuesses });
  app = running;
  return {
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
    cy: await playerBrowser(running, "cy@example.com", "Cyd"),
  };
}

function privateGame(ana: Browser, seats = 3): Promise<string> {
  return createdGame(ana, { game: "generic", seats, password: GAME_PASSWORD });
}

async function playersOf(browser: Browser, id: string): Promise<string[] | undefined> {
  return (await dataOf(await browser.showGame(id), GameViewSchema))?.players;
}

async function wrongGuesses(browser: Browser, id: string, count: number): Promise<string[]> {
  const results: string[] = [];
  for (let guess = 0; guess < count; guess += 1) {
    results.push(await joinResult(browser, { id, password: `wrong-${guess}` }));
  }
  return results;
}

describe("joining a private game with its password", () => {
  it("[lobby.join-private#server] refuses a player with no password and no invite, or a password that differs in case or spaces", async () => {
    const { ana, bo } = await startWithPlayers(false);
    const id = await privateGame(ana);

    const results = [
      await joinResult(bo, { id }),
      await joinResult(bo, { id, password: "Swordfish" }),
      await joinResult(bo, { id, password: ` ${GAME_PASSWORD}` }),
      await joinResult(bo, { id, password: `${GAME_PASSWORD} ` }),
    ];

    expect(results).toEqual(Array(4).fill("wrong-password"));
    expect(await playersOf(ana, id)).toEqual(["Ana"]);
  });

  it("[lobby.join-private#server] seats a player with the exact password", async () => {
    const { ana, bo } = await startWithPlayers(false);
    const id = await privateGame(ana);

    expect(await joinResult(bo, { id, password: GAME_PASSWORD })).toBe("joined");

    expect(await playersOf(ana, id)).toEqual(["Ana", "Bob"]);
  });

  it("[lobby.join-private#server] answers full to the right password when no seat is left", async () => {
    const { ana, bo, cy } = await startWithPlayers(false);
    const id = await privateGame(ana, 2);
    await joinResult(cy, { id, password: GAME_PASSWORD });

    expect(await joinResult(bo, { id, password: GAME_PASSWORD })).toBe("full");
  });

  it("[lobby.invite#wrong] asks for the password and refuses the player when the invite's last character is changed", async () => {
    const { ana, bo } = await startWithPlayers(false);
    const id = await privateGame(ana);
    const invite = await inviteOf(ana, id);
    const altered = `${invite.slice(0, -1)}${invite.endsWith("a") ? "b" : "a"}`;

    const view = await dataOf(await bo.showGame(id, altered), GameViewSchema);
    const result = await joinResult(bo, { id, invite: altered });

    expect(view).toMatchObject({ role: "visitor", needsPassword: true });
    expect(result).toBe("wrong-password");
    expect(await playersOf(ana, id)).toEqual(["Ana"]);
  });
});

describe("limits on guessing a password", () => {
  it("[lobby.guesses#five] refuses a sixth attempt, right or wrong, lets others in, and lets the player in 16 minutes after the first", async () => {
    const { ana, bo, cy } = await startWithPlayers(true);
    const id = await privateGame(ana);

    const wrong = await wrongGuesses(bo, id, 5);
    const sixth = await joinResult(bo, { id, password: GAME_PASSWORD });
    const other = await joinResult(cy, { id, password: GAME_PASSWORD });

    expect(wrong).toEqual(Array(5).fill("wrong-password"));
    expect(sixth).toBe("too-many-attempts");
    expect(other).toBe("joined");
    expect(await playersOf(ana, id)).toEqual(["Ana", "Cyd"]);
    advanceMinutes(16);
    expect(await joinResult(bo, { id, password: GAME_PASSWORD })).toBe("joined");
    expect(await playersOf(ana, id)).toEqual(["Ana", "Cyd", "Bob"]);
  });

  it("[lobby.guesses#five] lets a player over the limit in with the invite, and guess at another game", async () => {
    const { ana, bo } = await startWithPlayers(true);
    const id = await privateGame(ana);
    const other = await privateGame(ana);
    await wrongGuesses(bo, id, 6);

    expect(await joinResult(bo, { id: other, password: GAME_PASSWORD })).toBe("joined");
    expect(await joinResult(bo, { id, invite: await inviteOf(ana, id) })).toBe("joined");
  });

  it("[lobby.guesses#five] counts no attempt without a password, with the right invite, or with the right password", async () => {
    const { ana, bo, cy } = await startWithPlayers(true);
    const id = await privateGame(ana);
    const invite = await inviteOf(ana, id);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await joinResult(bo, { id });
      await joinResult(cy, { id, password: GAME_PASSWORD });
      await cy.leaveGame(id);
      await joinResult(cy, { id, invite });
      await cy.leaveGame(id);
    }

    expect(await wrongGuesses(bo, id, 5)).toEqual(Array(5).fill("wrong-password"));
    expect(await wrongGuesses(cy, id, 5)).toEqual(Array(5).fill("wrong-password"));
  });

  it("[lobby.guesses#at-once] answers 5 of 20 wrong passwords sent at once with wrong-password and 15 with too-many-attempts", async () => {
    const { ana, bo } = await startWithPlayers(true);
    const id = await privateGame(ana);

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, guess) => joinResult(bo, { id, password: `wrong-${guess}` })),
    );

    expect(results.filter((result) => result === "wrong-password")).toHaveLength(5);
    expect(results.filter((result) => result === "too-many-attempts")).toHaveLength(15);
  });

  it("[lobby.guesses#five] never refuses a guess outside production", async () => {
    const guesses = createPasswordGuesses(false);

    const taken = await Promise.all(Array.from({ length: 20 }, () => guesses.take("bo", "game")));

    expect(taken).toEqual(Array(20).fill(true));
  });
});
