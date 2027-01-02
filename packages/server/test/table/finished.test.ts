import { encodeJson } from "@wargaming/core/codec.ts";
import type { FinishChoice } from "@wargaming/core/model/game-result.ts";
import { GameStateSchema } from "@wargaming/core/model/game-state.ts";
import type { RollRequest } from "@wargaming/core/shared/change-request.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import { type Kysely, sql } from "kysely";
import { nanoid } from "nanoid";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { leaveGame } from "#/lobby/lobby.ts";
import { finishGame, reopenGame } from "#/lobby/results.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { createTableStore } from "#/table/table-store.ts";
import { insertGame, insertUser } from "#test/support/lobby.ts";
import { firstStandId, follower, moveStand, undo } from "#test/support/tables.ts";

const GAME = "game-1";
const DRAW: FinishChoice = { type: "drawn" };

let db: Kysely<Database>;
let live: LiveGames;
let draws: number;
let ana: string;
let bo: string;

beforeEach(async () => {
  draws = 0;
  db = openDatabase(IN_MEMORY);
  await migrateToLatest(db);
  ana = await insertUser(db, "Ana");
  bo = await insertUser(db, "Bo");
  await insertGame(db, { id: GAME, createdAt: new Date().toISOString() }, [ana, bo]);
  live = createLiveGames({
    store: createTableStore(db, { log: () => {} }),
    logError: () => {},
    random: () => {
      draws += 1;
      return 0;
    },
  });
});

afterEach(async () => {
  live.close();
  await db.destroy();
});

function finish(userId: string, result: FinishChoice = DRAW) {
  return live.changeResult(
    GAME,
    () => finishGame(db, userId, { id: GAME, players: ["Ana", "Bo"], result }),
    userId,
  );
}

function reopen(userId: string) {
  return live.changeResult(GAME, () => reopenGame(db, userId, GAME), userId);
}

async function stepCount(): Promise<number> {
  return (await db.selectFrom("gameSteps").select("seq").where("gameId", "=", GAME).execute())
    .length;
}

function historyText(history: SharedHistory) {
  return {
    states: history.states.map((state) => encodeJson(GameStateSchema, state)),
    entries: history.entries,
    step: history.step,
    seq: history.seq,
  };
}

async function standOfGame(): Promise<string> {
  const { history, stop } = await follower(live, GAME, ana);
  stop();
  return firstStandId(history);
}

describe("changing a finished game's table", () => {
  it("[result.table#server] refuses a new move and an undo, and answers a step sent again as the first time", async () => {
    const standId = await standOfGame();
    const moves = [100, 200, 300].map((x) => moveStand(standId, x));
    for (const move of moves) {
      await live.send(GAME, ana, move);
    }
    expect(await finish(ana)).toBe("finished");

    const answers = [
      await live.send(GAME, ana, moveStand(standId, 400)),
      await live.send(GAME, ana, undo(moves[2]?.id ?? "")),
      await live.send(GAME, ana, moves[1] ?? moveStand(standId, 0)),
    ];

    expect(answers).toEqual([
      { type: "refused", refusal: "finished" },
      { type: "refused", refusal: "finished" },
      { type: "accepted", seq: 2 },
    ]);
    expect(await stepCount()).toBe(3);
  });

  it("refuses a roll without drawing its dice", async () => {
    expect(await finish(ana)).toBe("finished");
    const roll: RollRequest = { id: nanoid(), type: "roll", dice: ["d6"], target: null };

    expect(await live.send(GAME, ana, roll)).toEqual({ type: "refused", refusal: "finished" });
    expect(draws).toBe(0);
  });

  it("asks the database whether the game is finished, not a copy in memory", async () => {
    const standId = await standOfGame();
    const followed = await follower(live, GAME, bo);
    await finishGame(db, ana, { id: GAME, players: ["Ana", "Bo"], result: DRAW });

    expect(await live.send(GAME, ana, moveStand(standId, 100))).toEqual({
      type: "refused",
      refusal: "finished",
    });
    await reopenGame(db, bo, GAME);
    expect(await live.send(GAME, ana, moveStand(standId, 100))).toEqual({
      type: "accepted",
      seq: 1,
    });
    followed.stop();
  });
});

describe("finishing in the game's queue", () => {
  it("doesn't load the table of a game that nobody has open", async () => {
    expect(await finish(ana)).toBe("finished");

    expect(live.isLoaded(GAME)).toBe(false);
    expect(await db.selectFrom("gameTables").select("gameId").execute()).toEqual([]);
  });

  it("has the same undo and redo steps after reopening as before finishing", async () => {
    const standId = await standOfGame();
    const first = moveStand(standId, 100);
    await live.send(GAME, ana, first);
    await live.send(GAME, ana, moveStand(standId, 200));
    await live.send(GAME, bo, undo(first.id));
    const before = await follower(live, GAME, ana);
    before.stop();

    expect(await finish(ana)).toBe("finished");
    expect(await reopen(bo)).toBe("reopened");

    const after = await follower(live, GAME, bo);
    expect(historyText(after.history)).toEqual(historyText(before.history));
    after.stop();
  });

  it("keeps the game as it was, and its queue going, when the transaction fails", async () => {
    const standId = await standOfGame();
    await sql`create trigger no_space before insert on gameResultPlayers
      begin select raise(abort, 'database or disk is full'); end`.execute(db);

    await expect(finish(ana)).rejects.toThrow("disk is full");

    expect(await db.selectFrom("gameResults").select("gameId").execute()).toEqual([]);
    expect(await live.send(GAME, ana, moveStand(standId, 100))).toEqual({
      type: "accepted",
      seq: 1,
    });
    await sql`drop trigger no_space`.execute(db);
    expect(await finish(ana)).toBe("finished");
  });

  it("keeps every step before the result when a move and the result arrive together", async () => {
    const standId = await standOfGame();

    const [moved, finished] = await Promise.all([
      live.send(GAME, bo, moveStand(standId, 100)),
      finish(ana),
    ]);

    expect(moved).toEqual({ type: "accepted", seq: 1 });
    expect(finished).toBe("finished");
    const reopened = await follower(live, GAME, ana);
    expect(sharedState(reopened.history).stands[0]?.position).toEqual({ x: 100, y: 0 });
    reopened.stop();
  });
});

const DRAWN_BY_ANA = {
  outcome: "drawn",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: false, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: expect.any(String),
};

describe("telling the open tables about the result", () => {
  it("sends the result at the start and after each change, in order with the steps", async () => {
    const standId = await standOfGame();
    const followed = await follower(live, GAME, bo);
    const order: string[] = [];
    followed.onStep = (step) => order.push(`step ${step.seq}`);
    followed.onResult = (result, by) => {
      followed.results.push({ result, by });
      order.push(`result ${result === null ? "none" : result.outcome} by ${by}`);
    };

    await live.send(GAME, ana, moveStand(standId, 100));
    await finish(ana);
    await reopen(bo);
    await live.send(GAME, ana, moveStand(standId, 200));

    expect(order).toEqual(["step 1", "result drawn by Ana", "result none by Bo", "step 2"]);
    expect(followed.results).toEqual([
      { result: null, by: null },
      { result: DRAWN_BY_ANA, by: "Ana" },
      { result: null, by: "Bo" },
    ]);
    followed.stop();
  });

  it("sends a finished game's result at the start, without who finished it", async () => {
    await finish(ana);

    const followed = await follower(live, GAME, bo);

    expect(followed.results).toEqual([{ result: DRAWN_BY_ANA, by: null }]);
    followed.stop();
  });

  it("doesn't miss a game finished while a follower starts", async () => {
    const started = follower(live, GAME, bo);
    const finished = finish(ana);

    const followed = await started;
    expect(await finished).toBe("finished");
    expect(followed.results).toEqual([
      { result: null, by: null },
      { result: DRAWN_BY_ANA, by: "Ana" },
    ]);
    followed.stop();
  });

  it("sends nothing when the result didn't change or the transaction failed", async () => {
    const followed = await follower(live, GAME, bo);
    await sql`create trigger no_space before insert on gameResultPlayers
      begin select raise(abort, 'database or disk is full'); end`.execute(db);
    await expect(finish(ana)).rejects.toThrow("disk is full");
    await sql`drop trigger no_space`.execute(db);

    expect(await reopen(ana)).toBe("not-finished");
    expect(await finish(ana)).toBe("finished");
    expect(await finish(bo)).toBe("already-finished");

    expect(followed.results).toEqual([
      { result: null, by: null },
      { result: DRAWN_BY_ANA, by: "Ana" },
    ]);
    followed.stop();
  });

  it("sends no result to someone who left the game", async () => {
    const followed = await follower(live, GAME, bo);
    await finish(ana);
    await leaveGame(db, bo, GAME);

    expect(await reopen(ana)).toBe("reopened");

    expect(followed.results).toEqual([
      { result: null, by: null },
      { result: DRAWN_BY_ANA, by: "Ana" },
    ]);
    expect(followed.closed).toEqual(["left"]);
  });

  it("logs a result it can't read, and answers with what happened all the same", async () => {
    const errors: string[] = [];
    const store = createTableStore(db, { log: () => {} });
    let reads = 0;
    live.close();
    live = createLiveGames({
      store: {
        ...store,
        resultOf: (gameId) => {
          reads += 1;
          return reads > 1
            ? Promise.reject(new Error("database is locked"))
            : store.resultOf(gameId);
        },
      },
      logError: (message) => errors.push(message),
      random: () => 0,
    });
    const followed = await follower(live, GAME, bo);

    expect(await finish(ana)).toBe("finished");

    expect(followed.results).toEqual([{ result: null, by: null }]);
    expect(errors).toEqual([`The result of game ${GAME} can't be sent: database is locked`]);
    followed.stop();
  });
});
