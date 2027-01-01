import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Browser } from "#test/support/browser.ts";
import { lastLinkIn } from "#test/support/emails.ts";
import { CreatedSchema, dataOf, GameViewSchema } from "#test/support/lobby.ts";
import { PASSWORD } from "#test/support/players.ts";
import {
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";

const PORT = "9231";
const SERVER_URL = `http://localhost:${PORT}`;
const GAME_PASSWORD = "swordfish";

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

/** Whether any file in `folder` holds `text`. */
function anyFileHolds(folder: string, text: string): boolean {
  return readdirSync(folder).some((name) => readFileSync(join(folder, name)).includes(text));
}

describe("a private game's password", () => {
  it("[lobby.private#create] is kept out of the database's files and the server's output", async () => {
    const folder = temporaryFolder();
    folders.push(folder);
    running = await startServer({ port: PORT, databaseUrl: join(folder, "db.sqlite") });
    const ana = await player(running, "ana@example.com", "Ana");

    const created = await ana.createGame({ game: "generic", seats: 2, password: GAME_PASSWORD });
    const { id } = await dataOf(created, CreatedSchema);

    expect(await dataOf(await ana.showGame(id), GameViewSchema)).toMatchObject({ isPrivate: true });
    expect(anyFileHolds(folder, "Ana")).toBe(true);
    expect(anyFileHolds(folder, GAME_PASSWORD)).toBe(false);
    const { output } = running;
    await stopServer(running.child);
    running = undefined;
    expect(anyFileHolds(folder, GAME_PASSWORD)).toBe(false);
    expect(`${output.stdout}${output.stderr}`).not.toContain(GAME_PASSWORD);
  });
});
