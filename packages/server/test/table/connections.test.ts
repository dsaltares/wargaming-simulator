import { encodeJson } from "@wargaming/core/codec.ts";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { Browser } from "#test/support/browser.ts";
import {
  type Following,
  firstStandOf,
  follow,
  openRawSocket,
  pageHeaders,
  playersOf,
  stepsOf,
  type TableClient,
  tableClient,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { moveStand } from "#test/support/tables.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

type Table = { running: TestApp; ana: Browser; bo: Browser; gameId: string };

async function startWithPlayers(options?: TestAppOptions) {
  const running = await startTestApp(options);
  app = running;
  const ana = await playerBrowser(running, "ana@example.com", "Ana");
  const bo = await playerBrowser(running, "bo@example.com", "Bob");
  return { running, ana, bo };
}

/** A Generic game of `Ana` and `Bo`. */
async function startWithTable(options?: TestAppOptions): Promise<Table> {
  const { running, ana, bo } = await startWithPlayers(options);
  const gameId = await createdGame(ana, { game: "generic", seats: 2 });
  await joinResult(bo, { id: gameId, invite: await inviteOf(ana, gameId) });
  return { running, ana, bo, gameId };
}

function clientOf(running: TestApp, browser: Browser): TableClient {
  const client = tableClient(running, pageHeaders(running, browser));
  clients.push(client);
  return client;
}

const ErrorCodeSchema = z.object({ data: z.object({ code: z.string() }) });

async function errorCodeOf(following: Following): Promise<string> {
  return ErrorCodeSchema.parse(await following.error).data.code;
}

const PRESENCE_WAIT = { timeout: 2_000 };
const ANA_HERE = { username: "Ana", connected: true };
const BO_AWAY = { username: "Bob", connected: false };
const BO_HERE = { username: "Bob", connected: true };

describe("who is connected", () => {
  it("[online.presence#joins] adds Bob as away when they join the game, and removes them when they leave", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const gameId = await createdGame(ana, { game: "generic", seats: 3 });
    const anaTable = follow(clientOf(running, ana), gameId);
    await expect.poll(() => playersOf(anaTable)).toEqual([ANA_HERE]);

    expect(await joinResult(bo, { id: gameId })).toBe("joined");
    await expect.poll(() => playersOf(anaTable), PRESENCE_WAIT).toEqual([ANA_HERE, BO_AWAY]);
    await bo.leaveGame(gameId);

    await expect.poll(() => playersOf(anaTable), PRESENCE_WAIT).toEqual([ANA_HERE]);
  });

  it("[online.presence#silent] shows Bob as away once their connection stops answering", async () => {
    const { running, ana, bo, gameId } = await startWithTable({
      keepAlive: { pingMs: 50, pongWaitMs: 50 },
    });
    const anaTable = follow(clientOf(running, ana), gameId);
    const silent = await openRawSocket(running, pageHeaders(running, bo));
    silent.socket.send(
      encodeJson(z.unknown(), {
        id: 1,
        method: "subscription",
        params: { path: "table.follow", input: { gameId } },
      }),
    );
    await expect.poll(() => playersOf(anaTable)).toEqual([ANA_HERE, BO_HERE]);

    await silent.closed;

    await expect.poll(() => playersOf(anaTable), { timeout: 30_000 }).toEqual([ANA_HERE, BO_AWAY]);
  });
});

describe("leaving a game with its table open", () => {
  it("ends Bob's table, to go to the game's page, and sends it nothing of later moves", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(anaClient, gameId)));
    const boTable = follow(clientOf(running, bo), gameId);
    await wholeGameOf(boTable);

    await bo.leaveGame(gameId);
    const code = await errorCodeOf(boTable);
    await anaClient.send(gameId, [moveStand(standId, 300)]);

    expect(code).toBe("FORBIDDEN");
    expect(stepsOf(boTable)).toEqual([]);
  });

  it("ends the tables of a deleted account, to go to /sign-in", async () => {
    const { running, bo, gameId } = await startWithTable();
    const boTable = follow(clientOf(running, bo), gameId);
    await wholeGameOf(boTable);

    expect((await bo.deleteAccount("Bob")).status).toBe(200);

    expect(await errorCodeOf(boTable)).toBe("UNAUTHORIZED");
  });

  it("ends a table within the period once its session ends", async () => {
    const { running, bo, gameId } = await startWithTable({ recheckMs: 50 });
    const boTable = follow(clientOf(running, bo), gameId);
    await wholeGameOf(boTable);

    await bo.signOut();

    expect(await errorCodeOf(boTable)).toBe("UNAUTHORIZED");
  });
});

/** Every row the game's table and log hold, as text. */
async function tableRows(running: TestApp, gameId: string): Promise<string> {
  const table = await running.db
    .selectFrom("gameTables")
    .selectAll()
    .where("gameId", "=", gameId)
    .execute();
  const steps = await running.db
    .selectFrom("gameSteps")
    .selectAll()
    .where("gameId", "=", gameId)
    .execute();
  return encodeJson(z.unknown(), [table, steps]);
}

describe("the log of a deleted account", () => {
  it("[online.log#deleted] keeps the table as it was, with Ana's steps of no player and nothing of Ana's", async () => {
    const { running, bo } = await startWithPlayers();
    // A username no random ID could hold by chance.
    const anabel = await playerBrowser(running, "anabel@example.com", "Anabel");
    const gameId = await createdGame(anabel, { game: "generic", seats: 2 });
    await joinResult(bo, { id: gameId, invite: await inviteOf(anabel, gameId) });
    const anaClient = clientOf(running, anabel);
    const standId = firstStandOf(await wholeGameOf(follow(anaClient, gameId)));
    await anaClient.send(gameId, [moveStand(standId, 100)]);
    await clientOf(running, bo).send(gameId, [moveStand(standId, 200)]);
    await anaClient.send(gameId, [moveStand(standId, 300)]);
    const anaId = (await anabel.user())?.id ?? "";
    const before = await wholeGameOf(follow(clientOf(running, bo), gameId));

    expect((await anabel.deleteAccount("Anabel")).status).toBe(200);
    const after = await wholeGameOf(follow(clientOf(running, bo), gameId));

    expect(after.hash).toBe(before.hash);
    expect(after.seq).toBe(3);
    const owners = await running.db
      .selectFrom("gameSteps")
      .select(["seq", "userId"])
      .where("gameId", "=", gameId)
      .orderBy("seq")
      .execute();
    expect(owners.map(({ userId }) => userId === null)).toEqual([true, false, true]);
    const rows = await tableRows(running, gameId);
    expect(anaId).not.toBe("");
    for (const trace of [anaId, "anabel@example.com", "Anabel"]) {
      expect(rows).not.toContain(trace);
    }
  });
});
