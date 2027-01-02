import { encodeJson } from "@wargaming/core/codec.ts";
import { type GameState, GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { type Change, ChangeSchema } from "@wargaming/core/shared/change.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { createTableStore } from "#/table/table-store.ts";
import { insertGame, insertUser } from "#test/support/lobby.ts";
import { collecting, firstStandId, follower, moveStand, undo } from "#test/support/tables.ts";

const GAME = "game-1";
const OTHER = "game-2";

let db: Kysely<Database>;
let errors: string[];
let logs: string[];
let ana: string;
let standId: string;
let moves: Change[];
let afterStep4: GameState;

beforeEach(async () => {
  db = openDatabase(IN_MEMORY);
  errors = [];
  logs = [];
  await migrateToLatest(db);
  ana = await insertUser(db, "Ana");
  await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana]);
  await insertGame(db, { id: OTHER, createdAt: new Date().toISOString() }, [ana]);
  const live = liveGames();
  const { history, stop } = await follower(live, GAME, ana);
  standId = firstStandId(history);
  moves = [100, 200, 300, 400].map((x) => moveStand(standId, x));
  for (const move of moves) {
    await live.send(GAME, ana, move);
  }
  stop();
  afterStep4 = sharedState((await opened(live)).history);
  logs = [];
});

afterEach(async () => {
  await db.destroy();
});

/** A server that has just started. */
function liveGames(): LiveGames {
  return createLiveGames({
    store: createTableStore(db, { log: (message) => logs.push(message) }),
    logError: (message) => errors.push(message),
    random: () => 0,
  });
}

async function opened(live: LiveGames, gameId = GAME) {
  const followed = await follower(live, gameId, ana);
  followed.stop();
  return followed;
}

function text(state: GameState): string {
  return encodeJson(GameStateSchema, state);
}

function hasNothingToUndoOrRedo(history: SharedHistory): boolean {
  return history.step === 0 && history.entries.length === 0;
}

async function keepState(state: GameState): Promise<void> {
  await db
    .updateTable("gameTables")
    .set({ state: text(state), stateHash: hashState(state) })
    .where("gameId", "=", GAME)
    .execute();
}

async function storeChangeText(seq: number, change: string): Promise<void> {
  await db
    .updateTable("gameSteps")
    .set({ change })
    .where("gameId", "=", GAME)
    .where("seq", "=", seq)
    .execute();
}

async function stepSeqs(): Promise<number[]> {
  const rows = await db
    .selectFrom("gameSteps")
    .select("seq")
    .where("gameId", "=", GAME)
    .orderBy("seq")
    .execute();
  return rows.map(({ seq }) => seq);
}

function keptAt(x: number): GameState {
  return {
    ...afterStep4,
    stands: afterStep4.stands.map((stand) => ({ ...stand, position: { x, y: 0 } })),
  };
}

const LOGGED = `The log of game ${GAME} no longer replays to its state; it goes on from that state`;

describe("a log that no longer replays to the kept state", () => {
  it("[online.rules-change#differs] shows the kept state with nothing to undo, and goes on from step 5", async () => {
    const kept = keptAt(999);
    await keepState(kept);
    const live = liveGames();

    const { history } = await opened(live);
    const move = moveStand(standId, 500);
    const answer = await live.send(GAME, ana, move);

    expect(text(sharedState(history))).toBe(text(kept));
    expect(hasNothingToUndoOrRedo(history)).toBe(true);
    expect(answer).toEqual({ type: "accepted", seq: 5 });
    expect(await live.send(GAME, ana, undo(move.id))).toEqual({ type: "accepted", seq: 6 });
    expect(text(sharedState((await opened(live)).history))).toBe(text(kept));
    expect(await stepSeqs()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(logs).toEqual([LOGGED]);
    expect(errors).toEqual([]);
  });

  it("[online.rules-change#again] after a restart shows step 5, and one undo gives the state kept after step 4", async () => {
    const kept = keptAt(999);
    await keepState(kept);
    const move = moveStand(standId, 500);
    await liveGames().send(GAME, ana, move);
    const afterStep5 = sharedState((await opened(liveGames())).history);

    const restarted = liveGames();
    const { history } = await opened(restarted);
    await restarted.send(GAME, ana, undo(move.id));

    expect(text(sharedState(history))).toBe(text(afterStep5));
    expect(sharedState(history).stands[0]?.position).toEqual({ x: 500, y: 0 });
    expect(history.entries.map(({ id }) => id)).toEqual([move.id]);
    expect(text(sharedState((await opened(restarted)).history))).toBe(text(kept));
    expect(logs).toEqual([LOGGED]);
  });

  it("goes on from the kept state when a step can't be decoded", async () => {
    await storeChangeText(2, "{not json");

    const { history } = await opened(liveGames());

    expect(text(sharedState(history))).toBe(text(afterStep4));
    expect(hasNothingToUndoOrRedo(history)).toBe(true);
    expect(history.seq).toBe(4);
    expect(await stepSeqs()).toEqual([1, 2, 3, 4]);
    expect(logs).toEqual([LOGGED]);
  });

  it("goes on from the kept state when a command of the log now fails", async () => {
    const failing = moveStand("unknown-stand-id-0000", 200, moves[1]?.id);
    await storeChangeText(2, encodeJson(ChangeSchema, failing));

    const { history } = await opened(liveGames());

    expect(text(sharedState(history))).toBe(text(afterStep4));
    expect(hasNothingToUndoOrRedo(history)).toBe(true);
    expect(logs).toEqual([LOGGED]);
  });

  it("logs the line once for a change of the rules, not at each opening", async () => {
    await keepState(keptAt(999));

    await opened(liveGames());
    await opened(liveGames());
    await opened(liveGames());

    expect(logs).toEqual([LOGGED]);
  });

  it("refuses an undo whose target is from before the new base, changing nothing", async () => {
    await keepState(keptAt(999));
    const live = liveGames();
    const before = await opened(live);

    const answer = await live.send(GAME, ana, undo(moves[3]?.id ?? ""));

    expect(answer).toEqual({ type: "refused", refusal: "not-current" });
    expect(text(sharedState((await opened(live)).history))).toBe(text(sharedState(before.history)));
    expect(await stepSeqs()).toEqual([1, 2, 3, 4]);
  });
});

describe("a kept state that can't be decoded", () => {
  it("fails to open the table and logs the error, without affecting other games", async () => {
    await db
      .updateTable("gameTables")
      .set({ state: "{not json", stateHash: "00000000000000" })
      .where("gameId", "=", GAME)
      .execute();
    const live = liveGames();

    await expect(live.follow(GAME, collecting(ana))).rejects.toThrow("can't be read");

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`The table of game ${GAME} can't be opened`);
    expect(live.isLoaded(GAME)).toBe(false);
    expect(firstStandId((await opened(live, OTHER)).history)).toBeDefined();
    expect(logs).toEqual([]);
  });
});
