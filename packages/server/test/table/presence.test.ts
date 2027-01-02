import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { leaveGame } from "#/lobby/lobby.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { type AcceptedStep, createTableStore, type TableStore } from "#/table/table-store.ts";
import { insertGame, insertUser } from "#test/support/lobby.ts";
import { firstStandId, follower, moveStand } from "#test/support/tables.ts";

const GAME = "game-1";

let db: Kysely<Database>;
let errors: string[];
let ana: string;
let bo: string;
const opened: LiveGames[] = [];

beforeEach(async () => {
  db = openDatabase(IN_MEMORY);
  errors = [];
  await migrateToLatest(db);
  ana = await insertUser(db, "Ana");
  bo = await insertUser(db, "Bo");
  await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo]);
});

afterEach(async () => {
  for (const live of opened.splice(0)) {
    live.close();
  }
  await db.destroy();
});

function tableStore(): TableStore {
  return createTableStore(db, { log: () => {} });
}

function liveGames(store: TableStore = tableStore()): LiveGames {
  const live = createLiveGames({
    store,
    logError: (message) => errors.push(message),
    random: () => 0,
  });
  opened.push(live);
  return live;
}

const ANA_HERE = { username: "Ana", connected: true };
const BO_AWAY = { username: "Bo", connected: false };
const BO_HERE = { username: "Bo", connected: true };

describe("who is connected", () => {
  it("sends a new follower the players in the order they joined, each connected or away", async () => {
    const live = liveGames();

    const anaTable = await follower(live, GAME, ana);

    expect(anaTable.players).toEqual([[ANA_HERE, BO_AWAY]]);
  });

  it("marks a player with two connections away only when both are gone", async () => {
    const live = liveGames();
    const anaTable = await follower(live, GAME, ana);

    const first = await follower(live, GAME, bo);
    const second = await follower(live, GAME, bo);
    first.stop();
    const afterOne = anaTable.players.at(-1);
    second.stop();

    expect(afterOne).toEqual([ANA_HERE, BO_HERE]);
    expect(anaTable.players).toEqual([
      [ANA_HERE, BO_AWAY],
      [ANA_HERE, BO_HERE],
      [ANA_HERE, BO_AWAY],
    ]);
    expect(second.players).toEqual([[ANA_HERE, BO_HERE]]);
  });

  it("reads the players again when told they changed, and closes the tables of whoever left", async () => {
    const live = liveGames();
    const anaTable = await follower(live, GAME, ana);
    const boTable = await follower(live, GAME, bo);

    await leaveGame(db, bo, GAME);
    await live.playersChanged(GAME);

    expect(boTable.closed).toEqual(["left"]);
    expect(anaTable.players.at(-1)).toEqual([ANA_HERE]);
    expect(anaTable.closed).toEqual([]);
  });

  it("does nothing when told of a game whose table isn't open", async () => {
    const live = liveGames();

    await leaveGame(db, bo, GAME);
    await live.playersChanged(GAME);

    expect(live.isLoaded(GAME)).toBe(false);
    expect(errors).toEqual([]);
  });
});

describe("leaving while a step is applied", () => {
  it("sends the step to nobody who left before it was sent, and closes their table", async () => {
    const store = tableStore();
    let stored = () => {};
    const isStored = new Promise<void>((resolve) => {
      stored = resolve;
    });
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const live = liveGames({
      ...store,
      storeStep: async (gameId: string, accepted: AcceptedStep) => {
        await store.storeStep(gameId, accepted);
        stored();
        await held;
      },
    });
    const anaTable = await follower(live, GAME, ana);
    const boTable = await follower(live, GAME, bo);

    const sending = live.send(GAME, ana, moveStand(firstStandId(anaTable.history), 100));
    await isStored;
    await leaveGame(db, bo, GAME);
    const told = live.playersChanged(GAME);
    release();

    expect(await sending).toEqual({ type: "accepted", seq: 1 });
    await told;
    expect(anaTable.steps.map(({ seq }) => seq)).toEqual([1]);
    expect(boTable.steps).toEqual([]);
    expect(boTable.closed).toEqual(["left"]);
  });
});

describe("checking open connections again", () => {
  it("closes a follower whose session ended, telling it to sign in", async () => {
    const live = liveGames();
    const anaTable = await follower(live, GAME, ana);
    const boTable = await follower(live, GAME, bo);

    boTable.signedIn = false;
    await live.recheck();

    expect(boTable.closed).toEqual(["signed-out"]);
    expect(anaTable.closed).toEqual([]);
    expect(anaTable.players.at(-1)).toEqual([ANA_HERE, BO_AWAY]);
  });

  it("follows a new username, and closes a follower who lost their seat", async () => {
    const live = liveGames();
    const anaTable = await follower(live, GAME, ana);
    const boTable = await follower(live, GAME, bo);

    await db.updateTable("users").set({ username: "Bob" }).where("id", "=", bo).execute();
    await live.recheck();
    const renamed = anaTable.players.at(-1);
    await db.deleteFrom("gamePlayers").where("userId", "=", bo).execute();
    await live.recheck();

    expect(renamed).toEqual([ANA_HERE, { username: "Bob", connected: true }]);
    expect(boTable.closed).toEqual(["left"]);
    expect(anaTable.players.at(-1)).toEqual([ANA_HERE]);
  });

  it("checks every follower once in each period", async () => {
    const live = createLiveGames({
      store: tableStore(),
      logError: () => {},
      random: () => 0,
      recheckMs: 20,
    });
    opened.push(live);
    const boTable = await follower(live, GAME, bo);

    boTable.signedIn = false;

    await expect.poll(() => boTable.closed).toEqual(["signed-out"]);
  });
});
