import type { FinishChoice } from "@wargaming/core/model/game-result.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { leaveGame } from "#/lobby/lobby.ts";
import { finishGame, reopenGame } from "#/lobby/results.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { createTableStore } from "#/table/table-store.ts";
import { insertGame, insertUser } from "#test/support/lobby.ts";
import { type Following, firstStandId, follower } from "#test/support/tables.ts";

const GAME = "game-1";
const DRAW: FinishChoice = { type: "drawn" };

let db: Kysely<Database>;
let live: LiveGames;
let ana: string;
let bo: string;
let cy: string;

beforeEach(async () => {
  db = openDatabase(IN_MEMORY);
  await migrateToLatest(db);
  ana = await insertUser(db, "Ana");
  bo = await insertUser(db, "Bob");
  cy = await insertUser(db, "Cyd");
  await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo, cy]);
  live = createLiveGames({
    store: createTableStore(db, { log: () => {} }),
    logError: () => {},
    random: () => 0,
  });
});

afterEach(async () => {
  live.close();
  await db.destroy();
});

function heldAt(standId: string, x: number): Preview {
  return { stands: [{ id: standId, position: { x, y: 0 }, facing: 0 }] };
}

/** The previews a follower was told, as `by` and where the first stand is drawn, or `end`. */
function drawn(following: Following): string[] {
  return following.previews.map(({ by, preview }) => {
    const stand = preview?.stands?.[0];
    return stand === undefined ? `${by} end` : `${by} ${stand.position.x}`;
  });
}

/** Followers of Ana, Bob and Cyd, each over its own connection, and the game's only stand. */
async function threeTables() {
  const anaTable = await follower(live, GAME, ana);
  const boTable = await follower(live, GAME, bo);
  const cyTable = await follower(live, GAME, cy);
  return { anaTable, boTable, cyTable, standId: firstStandId(anaTable.history) };
}

describe("passing previews on", () => {
  it("tells each follower of another connection, with the follower's ID and username", async () => {
    const { anaTable, boTable, cyTable, standId } = await threeTables();

    live.preview(GAME, anaTable.connection, heldAt(standId, 150));

    expect(boTable.previews).toEqual([
      { from: anaTable.id, by: "Ana", preview: heldAt(standId, 150) },
    ]);
    expect(drawn(cyTable)).toEqual(["Ana 150"]);
    expect(anaTable.previews).toEqual([]);
  });

  it("does nothing for a connection without a follower, or a game nobody has open", async () => {
    const { boTable, standId } = await threeTables();

    live.preview(GAME, {}, heldAt(standId, 150));
    live.preview("game-2", boTable.connection, heldAt(standId, 150));

    expect(drawn(boTable)).toEqual([]);
    expect(live.isLoaded("game-2")).toBe(false);
  });

  it("gives a new follower the latest previews, in the order the drags began", async () => {
    const { anaTable, boTable, standId } = await threeTables();
    live.preview(GAME, boTable.connection, heldAt(standId, 10));
    live.preview(GAME, anaTable.connection, heldAt(standId, 20));
    live.preview(GAME, boTable.connection, heldAt(standId, 30));

    const late = await follower(live, GAME, cy);

    expect(drawn(late)).toEqual(["Bob 30", "Ana 20"]);
  });

  it("puts a drag that ended and began again after the ones still held", async () => {
    const { anaTable, boTable, standId } = await threeTables();
    live.preview(GAME, anaTable.connection, heldAt(standId, 10));
    live.preview(GAME, boTable.connection, heldAt(standId, 20));
    live.preview(GAME, anaTable.connection, null);
    live.preview(GAME, anaTable.connection, heldAt(standId, 30));

    const late = await follower(live, GAME, cy);

    expect(drawn(late)).toEqual(["Bob 20", "Ana 30"]);
  });
});

describe("ending previews", () => {
  it("tells the others when the follower stops, or is dropped for leaving the game", async () => {
    const { anaTable, boTable, cyTable, standId } = await threeTables();
    live.preview(GAME, anaTable.connection, heldAt(standId, 150));
    live.preview(GAME, boTable.connection, heldAt(standId, 20));

    anaTable.stop();
    await leaveGame(db, bo, GAME);
    await live.playersChanged(GAME);

    expect(drawn(cyTable)).toEqual(["Ana 150", "Bob 20", "Ana end", "Bob end"]);
    expect(drawn(await follower(live, GAME, cy))).toEqual([]);
  });

  it("tells nobody of an end without a preview", async () => {
    const { anaTable, boTable } = await threeTables();

    live.preview(GAME, anaTable.connection, null);
    anaTable.stop();

    expect(boTable.previews).toEqual([]);
  });

  it("ends every preview when the game gets a result, and passes on none until it is reopened", async () => {
    const { anaTable, boTable, cyTable, standId } = await threeTables();
    live.preview(GAME, anaTable.connection, heldAt(standId, 150));

    await live.changeResult(
      GAME,
      () => finishGame(db, bo, { id: GAME, players: ["Ana", "Bob", "Cyd"], result: DRAW }),
      bo,
    );
    live.preview(GAME, anaTable.connection, heldAt(standId, 160));
    const finished = drawn(cyTable);
    await live.changeResult(GAME, () => reopenGame(db, bo, GAME), bo);
    live.preview(GAME, anaTable.connection, heldAt(standId, 170));

    expect(finished).toEqual(["Ana 150", "Ana end"]);
    expect(drawn(boTable)).toEqual(["Ana 150", "Ana end", "Ana 170"]);
  });
});
