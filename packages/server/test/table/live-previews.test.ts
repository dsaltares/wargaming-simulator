import type { Preview } from "@wargaming/core/shared/preview.ts";
import { afterEach, describe, expect, it } from "vitest";
import type { Browser } from "#test/support/browser.ts";
import {
  type Following,
  firstStandOf,
  follow,
  pageHeaders,
  previewsOf,
  type TableClient,
  tableClient,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

const CLOSE_WAIT = { timeout: 2_000 };

type Table = { running: TestApp; ana: Browser; bo: Browser; gameId: string };

/** A Generic game of `Ana` and `Bob`, whose table nobody has opened. */
async function startWithTable(): Promise<Table> {
  const running = await startTestApp();
  app = running;
  const ana = await playerBrowser(running, "ana@example.com", "Ana");
  const bo = await playerBrowser(running, "bo@example.com", "Bob");
  const gameId = await gameOf(ana, bo);
  return { running, ana, bo, gameId };
}

async function gameOf(owner: Browser, joiner: Browser): Promise<string> {
  const gameId = await createdGame(owner, { game: "generic", seats: 2 });
  await joinResult(joiner, { id: gameId, invite: await inviteOf(owner, gameId) });
  return gameId;
}

function clientOf(running: TestApp, browser: Browser): TableClient {
  const client = tableClient(running, pageHeaders(running, browser));
  clients.push(client);
  return client;
}

/** A follower of the game that has been sent the whole game, and the game's only stand. */
async function opened(client: TableClient, gameId: string) {
  const following = follow(client, gameId);
  const standId = firstStandOf(await wholeGameOf(following));
  return { following, standId };
}

function heldAt(standId: string, x: number, y = 50): Preview {
  return {
    stands: [{ id: standId, position: { x, y }, facing: 0 }],
    feedback: { type: "move", standId },
  };
}

/** The previews a follower received, as `by`, then where the first stand is drawn or `end`. */
function drawn(following: Following): string[] {
  return previewsOf(following).map(({ by, preview }) => {
    const stand = preview?.stands?.[0];
    return stand === undefined ? `${by} end` : `${by} ${stand.position.x}`;
  });
}

function lastEventOf(following: Following): string | undefined {
  const last = following.events.at(-1)?.data;
  if (last?.type === "result") {
    return last.result === null ? "result open" : "result finished";
  }
  return last?.type;
}

describe("who sends and sees previews", () => {
  it("[live.access#visitor] passes nothing on from a player of another game, and sends them nothing", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");
    const anaClient = clientOf(running, ana);
    const { following: anaTable, standId } = await opened(anaClient, gameId);
    const boClient = clientOf(running, bo);
    const { following: boTable } = await opened(boClient, gameId);
    const cyClient = clientOf(running, cy);
    const cyTable = follow(cyClient, gameId);
    await cyTable.error;

    await cyClient.preview(gameId, heldAt(standId, 999));
    await anaClient.preview(gameId, heldAt(standId, 150));
    await boClient.preview(gameId, heldAt(standId, 20));

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);
    await expect.poll(() => drawn(anaTable)).toEqual(["Bob 20"]);
    expect(cyTable.events).toEqual([]);
  });

  it("[live.access#left] sends nothing to the open table of a player who left in another tab", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { standId } = await opened(anaClient, gameId);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);

    await bo.leaveGame(gameId);
    await boTable.error;
    await anaClient.preview(gameId, heldAt(standId, 150));

    expect(previewsOf(boTable)).toEqual([]);
  });

  it('[live.access#invalid] drops a preview with a stand at "here", keeps the connection, and passes on the next', async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { following: anaTable, standId } = await opened(anaClient, gameId);
    const boClient = clientOf(running, bo);
    const { following: boTable } = await opened(boClient, gameId);
    const invalid = { stands: [{ id: standId, position: "here", facing: 0 }] };

    await anaClient.preview(gameId, invalid);
    await anaClient.preview(gameId, heldAt(standId, 150));
    await boClient.preview(gameId, heldAt(standId, 20));

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);
    await expect.poll(() => drawn(anaTable)).toEqual(["Bob 20"]);
    expect([running.errors, running.warnings, running.logs]).toEqual([[], [], []]);
    const stored = await running.db.selectFrom("gameSteps").select("seq").execute();
    expect(stored).toEqual([]);
  });

  it("[live.access#finished] ends the previews when the game is finished, and passes on no more", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { standId } = await opened(anaClient, gameId);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);
    await anaClient.preview(gameId, heldAt(standId, 150));
    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);

    await bo.finishGame({ id: gameId, players: ["Ana", "Bob"], result: { type: "drawn" } });
    await expect.poll(() => lastEventOf(boTable)).toBe("result finished");
    await anaClient.preview(gameId, heldAt(standId, 160));
    await bo.reopenGame(gameId);

    await expect.poll(() => lastEventOf(boTable)).toBe("result open");
    expect(drawn(boTable)).toEqual(["Ana 150", "Ana end"]);
    expect(boTable.events.map(({ data }) => data.type).slice(-3)).toEqual([
      "preview",
      "result",
      "result",
    ]);
  });

  it("refuses table.preview over HTTP", async () => {
    const { ana, gameId } = await startWithTable();

    const sent = await ana.post("/api/trpc/table.preview", { gameId, preview: null });

    expect(sent.status).toBe(404);
  });
});

describe("previews and the tables that open", () => {
  it("[live.drag#late] sends a table opened during a drag the whole game, then where the stand is held", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { standId } = await opened(anaClient, gameId);
    await anaClient.preview(gameId, heldAt(standId, 150));

    const boTable = follow(clientOf(running, bo), gameId);

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);
    expect(boTable.events[0]?.data.type).toBe("game");
  });

  it("[live.drag#two-tabs] passes a drag on to the player's other tab, and never back to its own", async () => {
    const { running, ana, gameId } = await startWithTable();
    const first = clientOf(running, ana);
    const { following: firstTable, standId } = await opened(first, gameId);
    const { following: secondTable } = await opened(clientOf(running, ana), gameId);

    await first.preview(gameId, heldAt(standId, 150));

    await expect.poll(() => drawn(secondTable)).toEqual(["Ana 150"]);
    expect(previewsOf(firstTable)).toEqual([]);
  });

  it("never sends a connection that follows a game twice its own preview, and keeps only its latest", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { following: firstTable, standId } = await opened(anaClient, gameId);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);
    await anaClient.preview(gameId, heldAt(standId, 150));
    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);

    const { following: secondTable } = await opened(anaClient, gameId);
    await anaClient.preview(gameId, heldAt(standId, 160));

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150", "Ana end", "Ana 160"]);
    expect([...previewsOf(firstTable), ...previewsOf(secondTable)]).toEqual([]);
  });
});

describe("a connection that follows more than once", () => {
  it("keeps the previews of two games it follows apart", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");
    const otherGame = await gameOf(ana, cy);
    const anaClient = clientOf(running, ana);
    const { standId } = await opened(anaClient, gameId);
    const { standId: otherStand } = await opened(anaClient, otherGame);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);
    const { following: cyTable } = await opened(clientOf(running, cy), otherGame);

    await anaClient.preview(gameId, heldAt(standId, 150));
    await anaClient.preview(otherGame, heldAt(otherStand, 30));
    await anaClient.preview(gameId, null);

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150", "Ana end"]);
    await expect.poll(() => drawn(cyTable)).toEqual(["Ana 30"]);
  });

  it("ends the preview of a follow that stops, and starts afresh when the connection follows again", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { following: dropped, standId } = await opened(anaClient, gameId);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);
    await anaClient.preview(gameId, heldAt(standId, 150));
    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);

    dropped.stop();
    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150", "Ana end"]);
    const { following: again } = await opened(anaClient, gameId);
    await anaClient.preview(gameId, heldAt(standId, 160));

    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150", "Ana end", "Ana 160"]);
    const [first, ended, second] = previewsOf(boTable);
    expect(ended?.from).toBe(first?.from);
    expect(second?.from).not.toBe(first?.from);
    expect(previewsOf(again)).toEqual([]);
  });
});

describe("a preview that ends with its connection", () => {
  it("[live.end#closed] tells the other tables within 2 seconds when the tab that drags is closed", async () => {
    const { running, ana, bo, gameId } = await startWithTable();
    const anaClient = clientOf(running, ana);
    const { standId } = await opened(anaClient, gameId);
    const { following: boTable } = await opened(clientOf(running, bo), gameId);
    await anaClient.preview(gameId, heldAt(standId, 150));
    await expect.poll(() => drawn(boTable)).toEqual(["Ana 150"]);

    await anaClient.close();

    await expect.poll(() => drawn(boTable), CLOSE_WAIT).toEqual(["Ana 150", "Ana end"]);
  });
});
