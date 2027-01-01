import { rmSync } from "node:fs";
import { join } from "node:path";
import { sharedState } from "@wargaming/core/shared/shared-history.ts";
import { afterEach, describe, expect, it } from "vitest";
import { Browser } from "#test/support/browser.ts";
import {
  firstStandOf,
  follow,
  stepsOf,
  type TableClient,
  tableClient,
  tableOf,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame } from "#test/support/lobby.ts";
import {
  runSeed,
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";
import { moveStand } from "#test/support/tables.ts";

const PASSWORD = "password1234";
const STOPS_WITHIN_MS = 5_000;

const servers: Started[] = [];
const clients: TableClient[] = [];
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(servers.splice(0).map((server) => stopServer(server.child)));
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

type Running = { url: string; databaseUrl: string; port: string };

async function seededServer(port: string): Promise<Running> {
  const folder = temporaryFolder();
  folders.push(folder);
  const databaseUrl = join(folder, "db.sqlite");
  expect((await runSeed({ databaseUrl })).code).toBe(0);
  return startedAgain({ url: `http://localhost:${port}`, databaseUrl, port });
}

async function startedAgain(running: Running): Promise<Running> {
  servers.push(await startServer({ port: running.port, databaseUrl: running.databaseUrl }));
  return running;
}

/** Sends `signal` to the running server and resolves with its exit code once it has exited. */
function signalled(signal: NodeJS.Signals): Promise<number | null> {
  const server = servers.pop();
  if (server === undefined) {
    throw new Error("No server is running");
  }
  const exited = new Promise<number | null>((resolve) => {
    server.child.once("exit", (code) => resolve(code));
  });
  server.child.kill(signal);
  return exited;
}

async function signedIn(running: Running, email: string): Promise<Browser> {
  const browser = new Browser(running.url);
  expect((await browser.signIn(email, PASSWORD)).status).toBe(200);
  return browser;
}

function clientOf(running: Running, browser: Browser): TableClient {
  const client = tableClient(running, { origin: running.url, cookie: browser.cookieHeader() });
  clients.push(client);
  return client;
}

/** Ana's Generic game, whose only stand Ana's table has moved `moves` times, to 100, 200 and so on. */
async function gameWithMoves(running: Running, moves: number) {
  const ana = await signedIn(running, "ana@example.com");
  const gameId = await createdGame(ana, { game: "generic", seats: 2 });
  const client = clientOf(running, ana);
  const standId = firstStandOf(await wholeGameOf(follow(client, gameId)));
  const changes = Array.from({ length: moves }, (_, k) => moveStand(standId, (k + 1) * 100));
  const answers = await client.send(gameId, changes);
  return { ana, gameId, standId, client, changes, answers };
}

// Each test starts servers as their own processes, which takes more than 5 s on a loaded machine.
describe("a table across restarts", { timeout: 30_000 }, () => {
  it("[online.persist#killed] keeps step 6 after the server is killed at once", async () => {
    const running = await seededServer("9221");
    const { ana, gameId, answers } = await gameWithMoves(running, 6);
    expect(answers.at(-1)).toEqual({ type: "accepted", seq: 6 });

    await signalled("SIGKILL");
    await startedAgain(running);

    const table = follow(clientOf(running, ana), gameId);
    const game = await wholeGameOf(table);
    expect(game).toMatchObject({ seq: 6, step: 6 });
    expect(sharedState(tableOf(table)).stands[0]?.position).toEqual({ x: 600, y: 0 });
  });

  it("gives a table that resumes after a restart exactly the steps it missed", async () => {
    const running = await seededServer("9222");
    const { ana, gameId, changes } = await gameWithMoves(running, 6);
    await signalled("SIGTERM");
    await startedAgain(running);

    const resumed = follow(clientOf(running, ana), gameId, "3");

    await expect.poll(() => stepsOf(resumed).length).toBe(3);
    const resumedSteps = resumed.events.filter(({ data }) => data.type === "step");
    expect(resumedSteps.map(({ id, data }) => [id, data.type])).toEqual([
      ["4", "step"],
      ["5", "step"],
      ["6", "step"],
    ]);
    expect(stepsOf(resumed).map((step) => step.change.id)).toEqual(
      changes.slice(3).map((change) => change.id),
    );
  });

  it("[online.once#restart] applies a change once when it is sent again after a restart", async () => {
    const running = await seededServer("9223");
    const { ana, gameId, standId, changes, answers } = await gameWithMoves(running, 1);
    const sent = performance.now();

    const code = await signalled("SIGTERM");

    expect(code).toBe(0);
    expect(performance.now() - sent).toBeLessThan(STOPS_WITHIN_MS);
    await startedAgain(running);
    const client = clientOf(running, ana);
    const table = follow(client, gameId);
    await wholeGameOf(table);
    const again = await client.send(gameId, changes);
    await client.send(gameId, [moveStand(standId, 250)]);

    expect(answers).toEqual([{ type: "accepted", seq: 1 }]);
    expect(again).toEqual([{ type: "accepted", seq: 1 }]);
    await expect.poll(() => stepsOf(table).map((step) => step.seq)).toEqual([2]);
    expect(tableOf(table)).toMatchObject({ seq: 2 });
    expect(sharedState(tableOf(table)).stands[0]?.position).toEqual({ x: 250, y: 0 });
  });
});
