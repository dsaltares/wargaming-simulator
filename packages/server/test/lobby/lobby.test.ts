import { GAME_NAME_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import type { VisitorView } from "#/lobby/lobby.ts";
import { Browser } from "#test/support/browser.ts";
import {
  CreatedSchema,
  dataOf,
  GameViewSchema,
  insertGame,
  insertUser,
  LobbySchema,
} from "#test/support/lobby.ts";
import { confirmedBrowser, playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(): Promise<TestApp> {
  app = await startTestApp();
  return app;
}

async function create(browser: Browser, input: Record<string, unknown>): Promise<string> {
  const response = await browser.createGame(input);
  expect(response.status).toBe(200);
  return (await dataOf(response, CreatedSchema)).id;
}

async function gameCount(running: TestApp): Promise<number> {
  return (await running.db.selectFrom("games").select("id").execute()).length;
}

async function userIdOf(running: TestApp, username: string): Promise<string> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  return user.id;
}

/** Puts a player in a game, as joining will. */
async function addPlayer(running: TestApp, gameId: string, username: string): Promise<void> {
  const userId = await userIdOf(running, username);
  await running.db
    .insertInto("gamePlayers")
    .values({ gameId, userId, joinedAt: new Date().toISOString() })
    .execute();
}

describe("who may ask about games", () => {
  it("refuses listing, showing and creating without a session, and without a username", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const id = await create(ana, { game: "generic", seats: 2 });
    const signedOut = new Browser(running.url, running.publicUrl);
    const nameless = await confirmedBrowser(running, "bo@example.com");

    const statuses: number[] = [];
    for (const browser of [signedOut, nameless]) {
      for (const response of [
        await browser.listGames(),
        await browser.showGame(id),
        await browser.createGame({ game: "generic", seats: 2 }),
      ]) {
        statuses.push(response.status);
      }
    }

    expect(statuses).toEqual([401, 401, 401, 403, 403, 403]);
    expect(await gameCount(running)).toBe(1);
  });

  it("[lobby.access#secrets] sends Bo no password, email address or invite of Ana's private game", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await create(ana, { game: "triumph", seats: 2, password: "swordfish" });
    const { inviteToken, passwordHash } = await running.db
      .selectFrom("games")
      .select(["inviteToken", "passwordHash"])
      .executeTakeFirstOrThrow();

    const sent = [await (await bo.listGames()).text(), await (await bo.showGame(id)).text()];

    expect(sent[0]).toContain(id);
    expect(sent[1]).toContain('"visitor"');
    for (const secret of ["swordfish", "ana@example.com", inviteToken, passwordHash ?? "no hash"]) {
      for (const text of sent) {
        expect(text).not.toContain(secret);
      }
    }
  });

  it("gives a visitor's answer no invite, and the type says so", () => {
    expectTypeOf<VisitorView>().not.toHaveProperty("inviteToken");
  });
});

describe("creating a game", () => {
  it("makes the creator its only player and shows them the invite", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");

    const id = await create(ana, { game: "triumph", name: "Friday battle", seats: 2 });

    const game = await dataOf(await ana.showGame(id), GameViewSchema);
    expect(game).toEqual({
      role: "player",
      id,
      game: "triumph",
      name: "Friday battle",
      seats: 2,
      players: ["Ana"],
      isPrivate: false,
      inviteToken: expect.stringMatching(/^[A-Za-z0-9_-]{21}$/),
    });
    const stored = await running.db.selectFrom("games").selectAll().executeTakeFirstOrThrow();
    expect(stored.aloneSince).toBe(stored.createdAt);
  });

  it("[lobby.create-players#server] refuses a Generic game for 1 and for 9, and a Triumph! game for 3", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");

    const responses = [
      await ana.createGame({ game: "generic", seats: 1 }),
      await ana.createGame({ game: "generic", seats: 9 }),
      await ana.createGame({ game: "triumph", seats: 3 }),
    ];

    expect(responses.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(await gameCount(running)).toBe(0);
  });

  it("trims the name, and refuses one of 41 characters", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");

    const id = await create(ana, { game: "generic", name: "  Friday battle  ", seats: 2 });
    const tooLong = await ana.createGame({ game: "generic", name: "x".repeat(41), seats: 2 });

    expect((await dataOf(await ana.showGame(id), GameViewSchema))?.name).toBe("Friday battle");
    expect(tooLong.status).toBe(400);
    expect(await tooLong.text()).toContain(GAME_NAME_MESSAGE);
    expect(await gameCount(running)).toBe(1);
  });

  it("calls an unnamed game after its longest-standing player, by their current username", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const id = await create(ana, { game: "generic", name: "   ", seats: 3 });
    await playerBrowser(running, "bo@example.com", "Bob");
    await addPlayer(running, id, "Bob");

    const before = await dataOf(await ana.showGame(id), GameViewSchema);
    await ana.setUsername("Anabel");
    const after = await dataOf(await ana.showGame(id), GameViewSchema);

    expect(before?.name).toBe("Ana's game");
    expect(after?.name).toBe("Anabel's game");
    expect(await running.db.selectFrom("games").select("name").executeTakeFirst()).toEqual({
      name: null,
    });
  });
});

describe("showing a game", () => {
  it("answers null for a game that doesn't exist", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");

    expect(await dataOf(await ana.showGame("nope"), GameViewSchema)).toBeNull();
  });

  it("asks a visitor for a private game's password, unless the address holds its invite", async () => {
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await create(ana, { game: "generic", seats: 2, password: "swordfish" });
    const player = await dataOf(await ana.showGame(id), GameViewSchema);
    const invite = player?.role === "player" ? player.inviteToken : "";

    const views = [
      await dataOf(await bo.showGame(id), GameViewSchema),
      await dataOf(await bo.showGame(id, invite), GameViewSchema),
      await dataOf(await bo.showGame(id, `${invite}x`), GameViewSchema),
    ];

    expect(views.map((view) => view?.role === "visitor" && view.needsPassword)).toEqual([
      true,
      false,
      true,
    ]);
    expect(views[0]).toMatchObject({ isPrivate: true, players: ["Ana"] });
  });
});

describe("listing games", () => {
  it("lists my games, the one joined last first, and the open games newest first, with their details", async () => {
    const running = await start();
    const browser = await playerBrowser(running, "cy@example.com", "Cyd");
    const cy = await userIdOf(running, "Cyd");
    const ana = await insertUser(running.db, "Ana");
    const bo = await insertUser(running.db, "Bo");
    const at = (hour: number) => `2027-01-01T${String(hour).padStart(2, "0")}:00:00.000Z`;
    const games = [
      { id: "skirmish", name: "Skirmish", seats: 3, createdAt: at(10), players: [ana, bo] },
      {
        id: "duel",
        name: "Duel",
        game: "triumph" as const,
        passwordHash: "hash",
        createdAt: at(11),
        players: [ana],
      },
      { id: "full", name: "Full", game: "triumph" as const, createdAt: at(12), players: [ana, bo] },
      { id: "mine", name: "Mine", seats: 4, createdAt: at(13), players: [cy] },
      { id: "joined", seats: 4, createdAt: at(9), players: [bo] },
    ];
    for (const { players, ...game } of games) {
      await insertGame(running.db, game, players);
    }
    await running.db
      .insertInto("gamePlayers")
      .values({ gameId: "joined", userId: cy, joinedAt: at(14) })
      .execute();

    const lobby = await dataOf(await browser.listGames(), LobbySchema);

    expect(lobby.myGames).toEqual([
      {
        id: "joined",
        game: "generic",
        name: "Bo's game",
        seats: 4,
        players: ["Bo", "Cyd"],
        isPrivate: false,
      },
      { id: "mine", game: "generic", name: "Mine", seats: 4, players: ["Cyd"], isPrivate: false },
    ]);
    expect(lobby.openGames).toEqual([
      { id: "duel", game: "triumph", name: "Duel", seats: 2, players: ["Ana"], isPrivate: true },
      {
        id: "skirmish",
        game: "generic",
        name: "Skirmish",
        seats: 3,
        players: ["Ana", "Bo"],
        isPrivate: false,
      },
    ]);
  });

  it("[lobby.open-games#most] lists 100 of 101 open games, leaving out the oldest", async () => {
    const running = await start();
    const ana = await insertUser(running.db, "Ana");
    for (let index = 0; index <= 100; index++) {
      const createdAt = new Date(Date.UTC(2027, 0, 1, 0, index)).toISOString();
      await insertGame(running.db, { id: `game-${index}`, createdAt }, [ana]);
    }
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");

    const { openGames } = await dataOf(await cy.listGames(), LobbySchema);

    expect(openGames).toHaveLength(100);
    expect(openGames[0]?.id).toBe("game-100");
    expect(openGames.map(({ id }) => id)).not.toContain("game-0");
  });
});
