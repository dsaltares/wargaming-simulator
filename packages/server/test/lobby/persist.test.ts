import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Browser } from "#test/support/browser.ts";
import { lastLinkIn } from "#test/support/emails.ts";
import {
  createdGame,
  dataOf,
  GameViewSchema,
  inviteOf,
  joinResult,
  LobbySchema,
} from "#test/support/lobby.ts";
import { PASSWORD } from "#test/support/players.ts";
import {
  type Env,
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";

const PORT = "9232";
const SERVER_URL = `http://localhost:${PORT}`;

let running: Started | undefined;
const folders: string[] = [];

afterEach(async () => {
  if (running) {
    await stopServer(running.child);
    running = undefined;
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

async function player(started: Started, email: string, username: string): Promise<Browser> {
  const browser = new Browser(SERVER_URL);
  expect((await browser.signUp(email, PASSWORD)).status).toBe(200);
  await expect.poll(() => started.output.stdout).toContain(`Email to ${email}`);
  await browser.open(lastLinkIn(started.output.stdout, SERVER_URL));
  expect((await browser.setUsername(username)).status).toBe(200);
  return browser;
}

async function restart(started: Started, env: Env): Promise<Started> {
  await stopServer(started.child);
  running = undefined;
  running = await startServer(env);
  return running;
}

describe("games across a restart", { timeout: 30_000 }, () => {
  it("[lobby.persist#restart] keeps a private game, its player and its invite", async () => {
    const folder = temporaryFolder();
    folders.push(folder);
    const env = { port: PORT, databaseUrl: join(folder, "db.sqlite") };
    running = await startServer(env);
    const ana = await player(running, "ana@example.com", "Ana");
    const bo = await player(running, "bo@example.com", "Bob");
    const id = await createdGame(ana, { game: "generic", seats: 3, password: "swordfish" });
    const invite = await inviteOf(ana, id);

    await restart(running, env);

    const { myGames } = await dataOf(await ana.listGames(), LobbySchema);
    expect(myGames).toEqual([
      { id, game: "generic", name: "Ana's game", seats: 3, players: ["Ana"], isPrivate: true },
    ]);
    expect(await joinResult(bo, { id, invite })).toBe("joined");
    expect(await dataOf(await bo.showGame(id), GameViewSchema)).toMatchObject({
      role: "player",
      players: ["Ana", "Bob"],
      inviteToken: invite,
    });
  });
});
