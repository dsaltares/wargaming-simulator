import { encodeJson } from "@wargaming/core/codec.ts";
import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { ChangeSchema } from "@wargaming/core/shared/change.ts";
import type { RollRequest } from "@wargaming/core/shared/change-request.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import { type Kysely, sql } from "kysely";
import { nanoid } from "nanoid";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { MIGRATIONS, migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { type AcceptedStep, createTableStore, type TableStore } from "#/table/table-store.ts";
import { insertGame, insertUser } from "#test/support/lobby.ts";
import {
  collecting,
  commandChange,
  firstStandId,
  follower,
  moveStand,
  redo,
  undo,
} from "#test/support/tables.ts";

const GAME = "game-1";

let db: Kysely<Database>;
let errors: string[];
let logs: string[];
let ana: string;
let bo: string;

beforeEach(() => {
  db = openDatabase(IN_MEMORY);
  errors = [];
  logs = [];
});

afterEach(async () => {
  await db.destroy();
});

async function withPlayers(migrations = MIGRATIONS): Promise<void> {
  await migrateToLatest(db, migrations);
  ana = await insertUser(db, "Ana");
  bo = await insertUser(db, "Bo");
}

function tableStore(): TableStore {
  return createTableStore(db, { log: (message) => logs.push(message) });
}

function liveGames(store: TableStore = tableStore(), random: RandomSource = () => 0): LiveGames {
  return createLiveGames({ store, logError: (message) => errors.push(message), random });
}

/** A source that counts up from `from`. */
function counting(from: number): RandomSource {
  let next = from;
  return () => next++;
}

function textOf(history: SharedHistory): string {
  return encodeJson(GameStateSchema, sharedState(history));
}

/** What a history shows and can undo and redo, as text. */
function historyText(history: SharedHistory) {
  return {
    states: history.states.map((state) => encodeJson(GameStateSchema, state)),
    entries: history.entries,
    step: history.step,
    seq: history.seq,
  };
}

function stepRows() {
  return db
    .selectFrom("gameSteps")
    .select(["seq", "changeId", "userId"])
    .where("gameId", "=", GAME)
    .orderBy("seq")
    .execute();
}

describe("opening a table", () => {
  beforeEach(async () => {
    await withPlayers();
    await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo]);
  });

  it("[online.start#same] gives both players the same new table when they open it at once", async () => {
    const live = liveGames();

    const [first, second] = await Promise.all([
      follower(live, GAME, ana),
      follower(live, GAME, bo),
    ]);

    expect(sharedState(first.history).stands.map(({ position }) => position)).toEqual([
      { x: 0, y: 0 },
    ]);
    expect(textOf(second.history)).toBe(textOf(first.history));
    expect(await db.selectFrom("gameTables").select("gameId").execute()).toEqual([
      { gameId: GAME },
    ]);
  });

  it("refuses someone who isn't in the game, and a game that doesn't exist", async () => {
    const cy = await insertUser(db, "Cy");
    const live = liveGames();

    expect(await live.follow(GAME, collecting(cy))).toEqual({ ok: false, refusal: "no-access" });
    expect(await live.follow("nope", collecting(ana))).toEqual({ ok: false, refusal: "no-access" });
    expect(live.isLoaded(GAME)).toBe(false);
  });

  it("loads a game for its first listener and drops it after its last", async () => {
    const live = liveGames();
    const first = await follower(live, GAME, ana);
    const second = await follower(live, GAME, bo);

    first.stop();
    expect(live.isLoaded(GAME)).toBe(true);
    second.stop();
    expect(live.isLoaded(GAME)).toBe(false);
  });
});

describe("an older database", () => {
  it("[online.start#older] starts a game from before tables as a new game of its pack", async () => {
    await withPlayers(MIGRATIONS.slice(0, 2));
    await insertGame(db, { id: GAME, game: "triumph", createdAt: new Date().toISOString() }, [ana]);
    expect(await migrateToLatest(db)).toEqual({
      ok: true,
      applied: ["003-game-tables", "004-google-accounts", "005-game-results"],
    });

    const { history } = await follower(liveGames(), GAME, ana);

    const state = sharedState(history);
    expect(state.game).toBe("triumph");
    expect(state.stands).toEqual([]);
    expect(state.deployment).toBeDefined();
    expect(history.seq).toBe(0);
  });
});

describe("changing a table", () => {
  let live: LiveGames;
  let standId: string;

  beforeEach(async () => {
    await withPlayers();
    await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo]);
    live = liveGames();
    const { history, stop } = await follower(live, GAME, ana);
    standId = firstStandId(history);
    stop();
  });

  it("[online.log#undone] keeps an undone move in the log", async () => {
    const first = moveStand(standId, 100);
    const undone = undo(first.id);
    const second = moveStand(standId, 200);

    expect(await live.send(GAME, ana, first)).toEqual({ type: "accepted", seq: 1 });
    expect(await live.send(GAME, bo, undone)).toEqual({ type: "accepted", seq: 2 });
    expect(await live.send(GAME, ana, second)).toEqual({ type: "accepted", seq: 3 });

    expect(await stepRows()).toEqual([
      { seq: 1, changeId: first.id, userId: ana },
      { seq: 2, changeId: undone.id, userId: bo },
      { seq: 3, changeId: second.id, userId: ana },
    ]);
    const { change } = await db
      .selectFrom("gameSteps")
      .select("change")
      .where("seq", "=", 2)
      .executeTakeFirstOrThrow();
    expect(change).toBe(encodeJson(ChangeSchema, undone));
  });

  it("tells every listener of each step, with who made it and the hash of its state", async () => {
    const anaFollows = await follower(live, GAME, ana);
    const boFollows = await follower(live, GAME, bo);
    const move = moveStand(standId, 100);

    await live.send(GAME, bo, move);

    const { hash } = await db
      .selectFrom("gameTables")
      .select("stateHash as hash")
      .executeTakeFirstOrThrow();
    expect(anaFollows.steps).toEqual([{ seq: 1, change: move, by: "Bo", hash }]);
    expect(boFollows.steps).toEqual(anaFollows.steps);
  });

  it("applies a change whose ID the game has once, and answers as it did the first time", async () => {
    const move = commandChange({
      type: "stands.move",
      args: { standIds: [standId], by: { x: 100, y: 0 } },
    });
    const { steps } = await follower(live, GAME, bo);

    expect(await live.send(GAME, ana, move)).toEqual({ type: "accepted", seq: 1 });
    expect(await live.send(GAME, ana, move)).toEqual({ type: "accepted", seq: 1 });
    expect(await liveGames().send(GAME, ana, move)).toEqual({ type: "accepted", seq: 1 });

    expect(await stepRows()).toHaveLength(1);
    expect(steps).toHaveLength(1);
    const reopened = await follower(liveGames(), GAME, ana);
    expect(sharedState(reopened.history).stands[0]?.position).toEqual({ x: 100, y: 0 });
  });

  it("refuses a change that fails, and one from someone who isn't in the game, telling nobody", async () => {
    const cy = await insertUser(db, "Cy");
    const { steps } = await follower(live, GAME, bo);

    expect(await live.send(GAME, ana, moveStand("unknown-stand-id-0000", 100))).toEqual({
      type: "refused",
      refusal: "stand-not-found",
    });
    expect(await live.send(GAME, cy, moveStand(standId, 100))).toEqual({
      type: "refused",
      refusal: "no-access",
    });
    expect(await live.send(GAME, ana, undo(standId))).toEqual({
      type: "refused",
      refusal: "not-current",
    });

    expect(await stepRows()).toEqual([]);
    expect(steps).toEqual([]);
  });

  it("applies changes that arrive together one after the other, in the order they came", async () => {
    const rotations = Array.from({ length: 20 }, (_, index) =>
      commandChange({ type: "stand.rotate", args: { standId, facing: index + 1 } }),
    );

    const answers = await Promise.all(rotations.map((change) => live.send(GAME, ana, change)));

    expect(answers.map((answer) => answer.type === "accepted" && answer.seq)).toEqual(
      rotations.map((_, index) => index + 1),
    );
    expect((await stepRows()).map(({ changeId }) => changeId)).toEqual(
      rotations.map(({ id }) => id),
    );
    const { history } = await follower(liveGames(), GAME, ana);
    expect(sharedState(history).stands[0]?.facing).toBe(20);
  });

  it("gives the same state, undo and redo steps after the game is dropped from memory and opened again", async () => {
    const moves = [100, 200, 300].map((x) => moveStand(standId, x));
    for (const move of moves) {
      await live.send(GAME, ana, move);
    }
    await live.send(GAME, bo, undo(moves[2]?.id ?? ""));
    await live.send(GAME, bo, undo(moves[1]?.id ?? ""));
    await live.send(GAME, ana, redo(moves[1]?.id ?? ""));
    const before = await follower(live, GAME, ana);
    before.stop();
    expect(live.isLoaded(GAME)).toBe(false);

    const after = await follower(live, GAME, ana);

    expect(historyText(after.history)).toEqual(historyText(before.history));
    expect(after.history.step).toBe(2);
    expect(after.history.entries).toHaveLength(3);
    expect(await live.send(GAME, bo, redo(moves[2]?.id ?? ""))).toEqual({
      type: "accepted",
      seq: 7,
    });
  });
});

describe("storing a step", () => {
  beforeEach(async () => {
    await withPlayers();
    await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo]);
  });

  it("shows nobody the dice of a roll that fails to be stored", async () => {
    const live = liveGames(tableStore(), counting(0));
    const followed = await follower(live, GAME, bo);
    await sql`create trigger no_space before update on gameTables when new.seq = 1
      begin select raise(abort, 'database or disk is full'); end`.execute(db);
    const roll: RollRequest = { id: nanoid(), type: "roll", dice: ["d6"], target: null };

    await expect(live.send(GAME, ana, roll)).rejects.toThrow("disk is full");

    expect(followed.steps).toEqual([]);
    expect(await stepRows()).toEqual([]);
    await sql`drop trigger no_space`.execute(db);
    expect(await live.send(GAME, ana, { ...roll, id: nanoid() })).toEqual({
      type: "accepted",
      seq: 1,
      command: {
        type: "dice.roll",
        args: { dice: [{ kind: "d6", face: 3 }], target: null, seed: 3 },
      },
    });
  });

  it("answers a roll resent after the server restarted with the seq and command of its step", async () => {
    const roll: RollRequest = { id: nanoid(), type: "roll", dice: ["d6", "d6"], target: 4 };
    const first = await liveGames(tableStore(), counting(0)).send(GAME, ana, roll);

    const resent = await liveGames(tableStore(), counting(10)).send(GAME, ana, roll);

    expect(first).toEqual({
      type: "accepted",
      seq: 1,
      command: {
        type: "dice.roll",
        args: {
          dice: [
            { kind: "d6", face: 1 },
            { kind: "d6", face: 2 },
          ],
          target: 4,
          seed: 2,
        },
      },
    });
    expect(resent).toEqual(first);
    expect(await stepRows()).toHaveLength(1);
  });

  it("tells nobody of a step whose transaction fails, and goes on from the state before it", async () => {
    const live = liveGames();
    const followed = await follower(live, GAME, bo);
    const standId = firstStandId(followed.history);
    await live.send(GAME, ana, moveStand(standId, 100));
    await sql`create trigger no_space before update on gameTables when new.seq = 2
      begin select raise(abort, 'database or disk is full'); end`.execute(db);

    await expect(live.send(GAME, ana, moveStand(standId, 200))).rejects.toThrow("disk is full");

    expect(followed.steps.map(({ seq }) => seq)).toEqual([1]);
    expect(await stepRows()).toHaveLength(1);
    await sql`drop trigger no_space`.execute(db);
    const rotation = commandChange({ type: "stand.rotate", args: { standId, facing: 900 } });
    expect(await live.send(GAME, ana, rotation)).toEqual({ type: "accepted", seq: 2 });
    const stand = sharedState((await follower(liveGames(), GAME, ana)).history).stands[0];
    expect(stand).toMatchObject({ position: { x: 100, y: 0 }, facing: 900 });
  });

  it("doesn't make one game wait for another", async () => {
    const other = "game-2";
    await insertGame(db, { id: other, createdAt: new Date().toISOString() }, [ana]);
    const store = tableStore();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const live = liveGames({
      ...store,
      storeStep: async (gameId: string, accepted: AcceptedStep) => {
        if (gameId === GAME) {
          await held;
        }
        await store.storeStep(gameId, accepted);
      },
    });
    const standOf = async (gameId: string) => {
      const { history, stop } = await follower(live, gameId, ana);
      stop();
      return firstStandId(history);
    };
    const [stand, otherStand] = [await standOf(GAME), await standOf(other)];
    const second = moveStand(stand, 200);

    const waiting = live.send(GAME, ana, moveStand(stand, 100));
    const behind = live.send(GAME, ana, second);
    const answered = await live.send(other, ana, moveStand(otherStand, 100));

    expect(answered).toEqual({ type: "accepted", seq: 1 });
    expect(await stepRows()).toEqual([]);
    release();
    expect(await waiting).toEqual({ type: "accepted", seq: 1 });
    expect(await behind).toEqual({ type: "accepted", seq: 2 });
  });
});
