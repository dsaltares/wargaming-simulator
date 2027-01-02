import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { sharedState } from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import { nanoid } from "nanoid";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { Browser } from "#test/support/browser.ts";
import {
  type Following,
  firstStandOf,
  follow,
  openRawSocket,
  pageHeaders,
  stepsOf,
  type TableClient,
  tableClient,
  tableOf,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { commandChange, moveStand, undo } from "#test/support/tables.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

type Table = { running: TestApp; ana: Browser; bo: Browser; gameId: string };

/** A Generic game of `Ana` and `Bo`, whose table nobody has opened. */
async function startWithTable(options?: TestAppOptions): Promise<Table> {
  const running = await startTestApp(options);
  app = running;
  const ana = await playerBrowser(running, "ana@example.com", "Ana");
  const bo = await playerBrowser(running, "bo@example.com", "Bob");
  const gameId = await createdGame(ana, { game: "generic", seats: 2 });
  await joinResult(bo, { id: gameId, invite: await inviteOf(ana, gameId) });
  return { running, ana, bo, gameId };
}

function clientOf(running: TestApp, browser?: Browser): TableClient {
  const client = tableClient(running, pageHeaders(running, browser));
  clients.push(client);
  return client;
}

function rotate(standId: string, facing: number) {
  return commandChange({ type: "stand.rotate", args: { standId, facing } });
}

function stepCount(running: TestApp, gameId: string): Promise<number> {
  return running.db
    .selectFrom("gameSteps")
    .select("seq")
    .where("gameId", "=", gameId)
    .execute()
    .then((rows) => rows.length);
}

const ErrorCodeSchema = z.object({ data: z.object({ code: z.string() }) });

async function errorCodeOf(following: Following): Promise<string> {
  return ErrorCodeSchema.parse(await following.error).data.code;
}

async function healthStatus(running: TestApp): Promise<number> {
  return (await fetch(`${running.url}/api/health`)).status;
}

describe("who can reach a table", () => {
  it("[online.access#refused] refuses no session, a player of another game, and another site's page", async () => {
    const { running, ana, gameId } = await startWithTable();
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");

    const signedOut = follow(clientOf(running), gameId);
    const stranger = follow(clientOf(running, cy), gameId);
    const foreign = pageHeaders(running, ana, "https://evil.test");

    expect(await errorCodeOf(signedOut)).toBe("UNAUTHORIZED");
    expect(await errorCodeOf(stranger)).toBe("FORBIDDEN");
    await expect(openRawSocket(running, foreign)).rejects.toThrow("Refused with 403");
    expect([...signedOut.events, ...stranger.events]).toEqual([]);
    expect(running.liveGames.isLoaded(gameId)).toBe(false);
  });

  it("answers the same whether or not the game exists, and says nothing of its table", async () => {
    const { running, gameId } = await startWithTable();
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");
    const client = clientOf(running, cy);

    const existing = follow(client, gameId);
    const missing = follow(client, "nope");
    const [toExisting, toMissing] = await Promise.all([existing.error, missing.error]);
    const sent = await Promise.all([
      client.send(gameId, [moveStand(nanoid(), 100)]),
      client.send("nope", [moveStand(nanoid(), 100)]),
    ]);

    expect(toExisting.message).toBe(toMissing.message);
    expect(ErrorCodeSchema.parse(toExisting).data).toEqual(ErrorCodeSchema.parse(toMissing).data);
    expect(sent).toEqual([
      [{ type: "refused", refusal: "no-access" }],
      [{ type: "refused", refusal: "no-access" }],
    ]);
    expect(await stepCount(running, gameId)).toBe(0);
  });

  it("checks the session and the seat again with every send", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const boClient = clientOf(running, bo);
    const standId = firstStandOf(await wholeGameOf(follow(boClient, gameId)));
    const anaClient = clientOf(running, ana);
    await wholeGameOf(follow(anaClient, gameId));

    await bo.leaveGame(gameId);
    const afterLeaving = await boClient.send(gameId, [moveStand(standId, 100)]);
    await ana.signOut();
    const afterSigningOut = anaClient.send(gameId, [moveStand(standId, 200)]);

    expect(afterLeaving).toEqual([{ type: "refused", refusal: "no-access" }]);
    await expect(afterSigningOut).rejects.toMatchObject({ data: { code: "UNAUTHORIZED" } });
    expect(await stepCount(running, gameId)).toBe(0);
  });

  it("refuses the table's procedures over HTTP", async () => {
    const { ana, gameId } = await startWithTable();
    const input = encodeURIComponent(encodeJson(z.unknown(), { gameId }));

    const followed = await ana.fetch(`/api/trpc/table.follow?input=${input}`);
    const sent = await ana.post("/api/trpc/table.send", { gameId, changes: [] });

    expect([followed.status, sent.status]).toEqual([404, 404]);
  });

  it("refuses an upgrade at any other path, and a failed connection never stops the server", async () => {
    const { running, ana, gameId } = await startWithTable();
    const headers = pageHeaders(running, ana);

    await expect(openRawSocket(running, headers, "/api/trpc")).rejects.toThrow("Refused with 404");
    await expect(openRawSocket(running, headers, "/")).rejects.toThrow("Refused with 404");
    const garbled = await openRawSocket(running, headers);
    garbled.socket.send("not json");
    garbled.socket.terminate();
    await garbled.closed;

    expect(await healthStatus(running)).toBe(200);
    expect(await wholeGameOf(follow(clientOf(running, ana), gameId))).toMatchObject({ seq: 0 });
    expect(running.errors).toEqual([]);
  });
});

describe("following and changing a table", () => {
  it("[online.order#own] makes steps 1 to 20, in order, of 20 rotations sent without waiting", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const anaTable = follow(anaClient, gameId);
    const boTable = follow(clientOf(running, bo), gameId);
    const standId = firstStandOf(await wholeGameOf(anaTable));
    await wholeGameOf(boTable);
    const changes = Array.from({ length: 20 }, (_, k) => rotate(standId, k + 1));

    const answers = await anaClient.send(gameId, changes);

    const seqs = Array.from({ length: 20 }, (_, k) => k + 1);
    expect(answers).toEqual(seqs.map((seq) => ({ type: "accepted", seq })));
    for (const table of [anaTable, boTable]) {
      await expect.poll(() => stepsOf(table).length).toBe(20);
      expect(stepsOf(table).map((step) => [step.seq, step.change.id, step.by])).toEqual(
        changes.map((change, k) => [k + 1, change.id, "Ana"]),
      );
      expect(sharedState(tableOf(table)).stands[0]?.facing).toBe(20);
    }
  });

  it("[online.order#invalid] refuses an unknown stand and an unknown command, telling nobody", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const boTable = follow(clientOf(running, bo), gameId);
    const standId = firstStandOf(await wholeGameOf(boTable));
    const unknownCommand = {
      id: nanoid(),
      type: "command",
      command: { type: "stand.fly", args: {} },
    };

    const answers = await anaClient.send(gameId, [moveStand(nanoid(), 100), unknownCommand]);
    const steps = await stepCount(running, gameId);
    const move = moveStand(standId, 100);
    await anaClient.send(gameId, [move]);

    expect(answers).toEqual([
      { type: "refused", refusal: "stand-not-found" },
      { type: "refused", refusal: "invalid" },
    ]);
    expect(steps).toBe(0);
    await expect.poll(() => stepsOf(boTable).length).toBe(1);
    expect(stepsOf(boTable)[0]).toMatchObject({ seq: 1, change: move });
  });

  it("answers for each change of a send, so that an invalid one doesn't refuse the others", async () => {
    const { running, ana, gameId } = await startWithTable();
    const client = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(client, gameId)));

    const answers = await client.send(gameId, [
      moveStand(standId, 100),
      { id: nanoid(), type: "command" },
      moveStand(standId, 200),
    ]);

    expect(answers).toEqual([
      { type: "accepted", seq: 1 },
      { type: "refused", refusal: "invalid" },
      { type: "accepted", seq: 2 },
    ]);
  });

  it("gives a follow that starts while steps are applied each of them once and in order", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(anaClient, gameId)));
    const boClient = clientOf(running, bo);
    const late: Following[] = [];

    for (let facing = 1; facing <= 30; facing++) {
      const sending = anaClient.send(gameId, [rotate(standId, facing)]);
      if (facing === 10) {
        late.push(follow(boClient, gameId), follow(boClient, gameId, "5"));
      }
      await sending;
    }

    const [whole, resumed] = late;
    if (whole === undefined || resumed === undefined) {
      throw new Error("Both followers started");
    }
    const first = await wholeGameOf(whole);
    await expect.poll(() => stepsOf(whole).at(-1)?.seq).toBe(30);
    expect(stepsOf(whole).map((step) => step.seq)).toEqual(range(first.seq + 1, 30));
    expect(sharedState(tableOf(whole)).stands[0]?.facing).toBe(30);
    await expect.poll(() => stepsOf(resumed).at(-1)?.seq).toBe(30);
    const resumedSteps = resumed.events.filter(({ data }) => data.type === "step");
    expect(resumedSteps.map(({ id, data }) => [id, data.type])).toEqual(
      range(6, 30).map((seq) => [String(seq), "step"]),
    );
  });

  it("marks the steps a resumed follow missed, and not the ones that come after", async () => {
    const { running, ana, gameId } = await startWithTable();
    const client = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(client, gameId)));
    await client.send(gameId, [moveStand(standId, 100), moveStand(standId, 200)]);

    const resumed = follow(client, gameId, "1");
    await expect.poll(() => stepsOf(resumed).length).toBe(1);
    await client.send(gameId, [moveStand(standId, 300)]);

    await expect.poll(() => stepsOf(resumed).length).toBe(2);
    expect(
      resumed.events.flatMap(({ data }) =>
        data.type === "step" ? [[data.step.seq, data.missed]] : [],
      ),
    ).toEqual([
      [2, true],
      [3, false],
    ]);
  });

  it("sends the whole game to a follow whose last step it can't go on from", async () => {
    const { running, ana, gameId } = await startWithTable();
    const client = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(client, gameId)));
    await client.send(gameId, [moveStand(standId, 100), moveStand(standId, 200)]);

    const followers = ["abc", "", "-1", "1.5", "3"].map((id) => follow(client, gameId, id));

    for (const following of followers) {
      const game = await wholeGameOf(following);
      expect(following.events[0]?.id).toBe("2");
      expect(game).toMatchObject({ seq: 2, step: 2 });
      expect(game.hash).toBe(hashState(sharedState(tableOf(following))));
    }
  });

  it("sends no email address in any answer", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const boTable = follow(clientOf(running, bo), gameId);
    const standId = firstStandOf(await wholeGameOf(boTable));

    const move = moveStand(standId, 100);
    const answers = await anaClient.send(gameId, [move, undo(move.id)]);
    await expect
      .poll(() => stepsOf(boTable).map((step) => step.change.type))
      .toEqual(["command", "undo"]);

    const text = encodeJson(z.unknown(), [answers, boTable.events]);
    expect(text).not.toContain("@example.com");
    expect(encodeJson(GameStateSchema, sharedState(tableOf(boTable)))).not.toContain("@");
  });
});

describe("messages that are too large", () => {
  it("[online.size#refused] closes a connection sent 2 MB, and the other goes on", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const raw = await openRawSocket(running, pageHeaders(running, ana));
    const boClient = clientOf(running, bo);
    const standId = firstStandOf(await wholeGameOf(follow(boClient, gameId)));
    const padding = "x".repeat(2 * 1024 * 1024);
    const huge = { ...moveStand(standId, 100), padding };

    raw.socket.send(
      encodeJson(z.unknown(), {
        id: 1,
        method: "mutation",
        params: { path: "table.send", input: { gameId, changes: [huge] } },
      }),
    );

    expect(await raw.closed).toBe(1009);
    expect(await boClient.send(gameId, [moveStand(standId, 200)])).toEqual([
      { type: "accepted", seq: 1 },
    ]);
    expect(await stepCount(running, gameId)).toBe(1);
  });
});

describe("connections that go silent", () => {
  const keepAlive = { pingMs: 50, pongWaitMs: 50 };
  const DataSchema = z.object({ result: z.object({ type: z.literal("data") }) });

  /**
   * A raw connection that follows the game, answering the server's pings only if `answers`. `followed` resolves
   * with the first data it is sent, the whole game, which the server sends once the game is loaded.
   */
  async function rawFollower(table: Table, answers: boolean) {
    const raw = await openRawSocket(table.running, pageHeaders(table.running, table.ana));
    let pings = 0;
    let wasSent = () => {};
    const followed = new Promise<void>((resolve) => {
      wasSent = resolve;
    });
    raw.socket.on("message", (data) => {
      if (decodeJson(DataSchema, String(data)).ok) {
        wasSent();
      }
      if (String(data) === "PING") {
        pings += 1;
        if (answers) {
          raw.socket.send("PONG");
        }
      }
    });
    raw.socket.send(
      encodeJson(z.unknown(), {
        id: 1,
        method: "subscription",
        params: { path: "table.follow", input: { gameId: table.gameId } },
      }),
    );
    return { ...raw, followed, pings: () => pings };
  }

  it("keeps a connection that answers pings however long it sends nothing else", async () => {
    const table = await startWithTable({ keepAlive });
    const follower = await rawFollower(table, true);

    await expect.poll(() => follower.pings(), { timeout: 5_000 }).toBeGreaterThanOrEqual(10);

    expect(follower.socket.readyState).toBe(follower.socket.OPEN);
    expect(table.running.liveGames.isLoaded(table.gameId)).toBe(true);
    follower.socket.close();
  });

  it("closes a connection that leaves a ping unanswered, and drops its game from memory", async () => {
    const table = await startWithTable({ keepAlive });
    const silent = await rawFollower(table, false);
    await silent.followed;

    await silent.closed;

    expect(silent.pings()).toBe(1);
    await expect.poll(() => table.running.liveGames.isLoaded(table.gameId)).toBe(false);
  });

  it("keeps the game in memory while another connection follows it", async () => {
    const table = await startWithTable({ keepAlive });
    const boClient = clientOf(table.running, table.bo);
    const standId = firstStandOf(await wholeGameOf(follow(boClient, table.gameId)));
    const silent = await rawFollower(table, false);
    await silent.followed;

    await silent.closed;

    expect(table.running.liveGames.isLoaded(table.gameId)).toBe(true);
    expect(await boClient.send(table.gameId, [moveStand(standId, 100)])).toEqual([
      { type: "accepted", seq: 1 },
    ]);
  });
});

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}
