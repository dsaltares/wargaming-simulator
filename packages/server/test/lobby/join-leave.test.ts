import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Browser } from "#test/support/browser.ts";
import { advanceMinutes, DAY_0, fakeDate } from "#test/support/clock.ts";
import {
  createdGame,
  dataOf,
  GameViewSchema,
  gameCount,
  insertGame,
  insertUser,
  inviteOf,
  joinResult,
  LobbySchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

type Players = { running: TestApp; ana: Browser; bo: Browser; cy: Browser };

async function startWithPlayers(): Promise<Players> {
  const running = await startTestApp();
  app = running;
  return {
    running,
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
    cy: await playerBrowser(running, "cy@example.com", "Cyd"),
  };
}

async function playersOf(browser: Browser, id: string): Promise<string[] | undefined> {
  return (await dataOf(await browser.showGame(id), GameViewSchema))?.players;
}

async function aloneSinceOf(running: TestApp, id: string): Promise<string | null> {
  const game = await running.db
    .selectFrom("games")
    .select("aloneSince")
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  return game.aloneSince;
}

async function gamesOf(running: TestApp, username: string): Promise<number> {
  const rows = await running.db
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select("gamePlayers.gameId")
    .where("users.username", "=", username)
    .execute();
  return rows.length;
}

async function userIdOf(running: TestApp, username: string): Promise<string> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  return user.id;
}

/** Puts `username` in `count` games of someone else's, written straight into the database. */
async function fillGames(running: TestApp, username: string, count: number): Promise<string[]> {
  const userId = await userIdOf(running, username);
  const other = await insertUser(running.db, `Other${username}`);
  const ids = Array.from({ length: count }, (_, index) => `filler-${index}`);
  for (const id of ids) {
    await insertGame(running.db, { id, seats: 3, createdAt: DAY_0.toISOString() }, [other, userId]);
  }
  return ids;
}

describe("joining a game", () => {
  it("adds the player as its last one", async () => {
    const { ana, bo } = await startWithPlayers();
    const id = await createdGame(ana, { game: "triumph", seats: 2 });

    expect(await joinResult(bo, { id })).toBe("joined");

    expect(await playersOf(ana, id)).toEqual(["Ana", "Bob"]);
    expect((await dataOf(await bo.listGames(), LobbySchema)).myGames.map((g) => g.id)).toEqual([
      id,
    ]);
  });

  it("[lobby.join#race] lets exactly one of two players take the last seat at once", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const id = await createdGame(ana, { game: "triumph", seats: 2 });

    const results = await Promise.all([joinResult(bo, { id }), joinResult(cy, { id })]);

    expect(results.toSorted()).toEqual(["full", "joined"]);
    const players = await playersOf(ana, id);
    expect(players).toHaveLength(2);
    expect(players?.[1]).toBe(results[0] === "joined" ? "Bob" : "Cyd");
  });

  it("never seats more players than seats, however many ask at once", async () => {
    const running = await startTestApp();
    app = running;
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const id = await createdGame(ana, { game: "generic", seats: 3 });
    const others: Browser[] = [];
    for (const name of ["Bob", "Cyd", "Dan", "Eve", "Fay"]) {
      others.push(await playerBrowser(running, `${name.toLowerCase()}@example.com`, name));
    }

    const results = await Promise.all(others.map((browser) => joinResult(browser, { id })));

    expect(results.filter((result) => result === "joined")).toHaveLength(2);
    expect(results.filter((result) => result === "full")).toHaveLength(3);
    expect(await playersOf(ana, id)).toHaveLength(3);
  });

  it("[lobby.join#twice] answers joined to both of a player's tabs, and seats them once", async () => {
    const { ana, bo } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 3 });

    const results = await Promise.all([joinResult(bo, { id }), joinResult(bo, { id })]);

    expect(results).toEqual(["joined", "joined"]);
    expect(await playersOf(bo, id)).toEqual(["Ana", "Bob"]);
  });

  it("answers joined to a player already in a full game, and full to anyone else", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const id = await createdGame(ana, { game: "triumph", seats: 2 });
    await joinResult(bo, { id });

    expect(await joinResult(ana, { id })).toBe("joined");
    expect(await joinResult(cy, { id })).toBe("full");
    expect(await playersOf(ana, id)).toEqual(["Ana", "Bob"]);
  });

  it("answers not-found for a game that doesn't exist", async () => {
    const { bo } = await startWithPlayers();

    expect(await joinResult(bo, { id: "nope" })).toBe("not-found");
  });

  it("lets a player into a private game only with its invite", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 3, password: "swordfish" });
    const invite = await inviteOf(ana, id);

    const refused = [
      await joinResult(bo, { id }),
      await joinResult(bo, { id, invite: `${invite}x` }),
      await joinResult(bo, { id, password: "swordfish" }),
    ];
    const invited = await joinResult(cy, { id, invite });

    expect(refused).toEqual(["wrong-password", "wrong-password", "wrong-password"]);
    expect(invited).toBe("joined");
    expect(await playersOf(ana, id)).toEqual(["Ana", "Cyd"]);
  });

  it("[lobby.invite#same] gives every player the same invite, of at least 21 characters", async () => {
    const { ana, bo } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 3 });
    await joinResult(bo, { id });

    const invites = [await inviteOf(ana, id), await inviteOf(bo, id)];

    expect(invites[0]).toBe(invites[1]);
    expect(invites[0]?.length).toBeGreaterThanOrEqual(21);
  });
});

describe("leaving a game", () => {
  it("frees the player's seat, and keeps the game for the others", async () => {
    const { ana, bo } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 3 });
    await joinResult(bo, { id });

    expect((await ana.leaveGame(id)).status).toBe(200);

    expect(await playersOf(bo, id)).toEqual(["Bob"]);
    expect((await dataOf(await ana.listGames(), LobbySchema)).myGames).toEqual([]);
  });

  it("deletes the game when its last player leaves", async () => {
    const { running, ana } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 2 });

    await ana.leaveGame(id);

    expect(await dataOf(await ana.showGame(id), GameViewSchema)).toBeNull();
    expect(await gameCount(running.db)).toBe(0);
  });

  it("changes nothing when the player isn't in the game", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    const before = await running.db.selectFrom("games").selectAll().execute();

    expect((await bo.leaveGame(id)).status).toBe(200);
    expect((await bo.leaveGame("nope")).status).toBe(200);

    expect(await running.db.selectFrom("games").selectAll().execute()).toEqual(before);
    expect(await playersOf(ana, id)).toEqual(["Ana"]);
  });

  it("[lobby.open-games#reopened] lists a full game as open again once a seat comes free", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const id = await createdGame(ana, { game: "triumph", name: "Full", seats: 2 });
    await joinResult(bo, { id });
    const whileFull = await dataOf(await cy.listGames(), LobbySchema);

    await bo.leaveGame(id);
    const { openGames } = await dataOf(await cy.listGames(), LobbySchema);

    expect(whileFull.openGames).toEqual([]);
    expect(openGames).toEqual([
      { id, game: "triumph", name: "Full", seats: 2, players: ["Ana"], isPrivate: false },
    ]);
  });
});

describe("how long a game has had one player", () => {
  it("is set exactly while the game has one player, from the last time that began", async () => {
    fakeDate();
    const { running, ana, bo, cy } = await startWithPlayers();
    const id = await createdGame(ana, { game: "generic", seats: 3 });
    const created = new Date().toISOString();
    const seen = [await aloneSinceOf(running, id)];

    advanceMinutes(10);
    await joinResult(bo, { id });
    seen.push(await aloneSinceOf(running, id));
    await joinResult(cy, { id });
    advanceMinutes(10);
    await cy.leaveGame(id);
    seen.push(await aloneSinceOf(running, id));
    advanceMinutes(10);
    const leftAlone = new Date().toISOString();
    await bo.leaveGame(id);
    seen.push(await aloneSinceOf(running, id));
    advanceMinutes(10);
    await bo.leaveGame(id);
    seen.push(await aloneSinceOf(running, id));

    expect(seen).toEqual([created, null, null, leftAlone, leftAlone]);
  });
});

describe("the order of my games", () => {
  it("[lobby.my-games#order] lists the game joined last first, and neither game as open", async () => {
    const { ana, bo } = await startWithPlayers();
    const duel = await createdGame(ana, { game: "triumph", name: "Duel", seats: 2 });
    const skirmish = await createdGame(bo, { game: "triumph", name: "Skirmish", seats: 2 });
    await joinResult(ana, { id: skirmish });

    const { myGames, openGames } = await dataOf(await ana.listGames(), LobbySchema);

    expect(myGames.map(({ name }) => name)).toEqual(["Skirmish", "Duel"]);
    expect(myGames[0]?.players).toEqual(["Bob", "Ana"]);
    expect(openGames.map(({ id }) => id)).not.toContain(duel);
    expect(openGames.map(({ id }) => id)).not.toContain(skirmish);
  });
});

describe("twenty games at once", () => {
  it("[lobby.limit#reached] refuses a twenty-first game, created or joined, until one is left", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const [first = ""] = await fillGames(running, "Ana", 19);
    const bosGame = await createdGame(bo, { game: "generic", seats: 2 });

    await createdGame(ana, { game: "generic", seats: 2 });
    const created = await ana.createGame({ game: "generic", seats: 2 });
    const joined = await joinResult(ana, { id: bosGame });
    const gamesAtTheLimit = await gameCount(running.db);
    await ana.leaveGame(first);
    const joinedAfterLeaving = await joinResult(ana, { id: bosGame });

    expect(created.status).toBe(409);
    expect(await created.text()).toContain(GAME_LIMIT_MESSAGE);
    expect(joined).toBe("too-many-games");
    expect(gamesAtTheLimit).toBe(21);
    expect(joinedAfterLeaving).toBe("joined");
    expect(await playersOf(bo, bosGame)).toEqual(["Bob", "Ana"]);
    expect(await gamesOf(running, "Ana")).toBe(20);
  });

  it("keeps a player in at most 20 games, however many requests arrive at once", async () => {
    const { running, ana, bo } = await startWithPlayers();
    await fillGames(running, "Ana", 18);
    const others: string[] = [];
    for (let index = 0; index < 4; index++) {
      others.push(await createdGame(bo, { game: "generic", seats: 3 }));
    }

    const [joins, creations] = await Promise.all([
      Promise.all(others.map((id) => joinResult(ana, { id }))),
      Promise.all(others.map(() => ana.createGame({ game: "generic", seats: 2 }))),
    ]);

    const accepted =
      joins.filter((result) => result === "joined").length +
      creations.filter(({ status }) => status === 200).length;
    expect(accepted).toBe(2);
    expect(await gamesOf(running, "Ana")).toBe(20);
  });
});
