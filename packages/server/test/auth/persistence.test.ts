import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "#/db/client.ts";
import { Browser } from "#test/support/browser.ts";
import { lastLinkIn } from "#test/support/emails.ts";
import {
  type Env,
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";

const PASSWORD = "correct horse battery";
const SECRET = "a-secret-for-this-test-only-0123456789";

const running: Started[] = [];
const folders: string[] = [];

afterEach(async () => {
  await Promise.all(running.splice(0).map(({ child }) => stopServer(child)));
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function newFolder(): string {
  const folder = temporaryFolder();
  folders.push(folder);
  return folder;
}

async function start(env: Env): Promise<Started> {
  const started = await startServer(env);
  running.push(started);
  return started;
}

async function restart(started: Started, env: Env): Promise<Started> {
  await stopServer(started.child);
  return await start(env);
}

function serverUrl(env: Env): string {
  return `http://localhost:${env.port}`;
}

/** Signs `email` up and returns the link the server printed for it. */
async function signUp(started: Started, browser: Browser, email: string, env: Env) {
  const response = await browser.signUp(email, PASSWORD);
  expect(response.status).toBe(200);
  await expect.poll(() => started.output.stdout).toContain(`Email to ${email}`);
  return lastLinkIn(started.output.stdout, serverUrl(env));
}

async function signedInBrowser(started: Started, env: Env, email: string): Promise<Browser> {
  const browser = new Browser(serverUrl(env));
  await browser.open(await signUp(started, browser, email, env));
  return browser;
}

async function storedEmails(databaseUrl: string): Promise<string[]> {
  const db = openDatabase(databaseUrl);
  try {
    const users = await db.selectFrom("users").select("email").execute();
    return users.map((user) => user.email);
  } finally {
    await db.destroy();
  }
}

describe("the database file", { timeout: 30_000 }, () => {
  it("[server.database#create] creates the file and its folder, and keeps the account in it", async () => {
    const databaseUrl = join(newFolder(), "missing", "db.sqlite");
    const env = { port: "9201", databaseUrl };
    const started = await start(env);

    await signUp(started, new Browser(serverUrl(env)), "ana@example.com", env);

    expect(existsSync(databaseUrl)).toBe(true);
    expect(await storedEmails(databaseUrl)).toEqual(["ana@example.com"]);
  });

  it("[server.database#kept] keeps a confirmed account across a restart", async () => {
    const env = { port: "9202", databaseUrl: join(newFolder(), "db.sqlite") };
    const started = await start(env);
    await signedInBrowser(started, env, "ana@example.com");

    await restart(started, env);
    const browser = new Browser(serverUrl(env));
    const response = await browser.signIn("ana@example.com", PASSWORD);

    expect(response.status).toBe(200);
    expect((await browser.user())?.email).toBe("ana@example.com");
  });
});

describe("staying signed in", { timeout: 30_000 }, () => {
  it("[account.session#restart] keeps a browser signed in across a restart", async () => {
    const env = { port: "9203", databaseUrl: join(newFolder(), "db.sqlite") };
    const started = await start(env);
    const browser = await signedInBrowser(started, env, "ana@example.com");

    await restart(started, env);

    expect((await browser.user())?.email).toBe("ana@example.com");
  });
});

describe("secrets", { timeout: 30_000 }, () => {
  it("[account.secrets#hash] stores only differing hashes, and prints no password", async () => {
    const folder = newFolder();
    const env = { port: "9204", databaseUrl: join(folder, "db.sqlite") };
    const started = await start(env);
    await signUp(started, new Browser(serverUrl(env)), "bo@example.com", env);
    await signedInBrowser(started, env, "ana@example.com");
    await new Browser(serverUrl(env)).signIn("ana@example.com", PASSWORD);

    const db = openDatabase(env.databaseUrl);
    const hashes = await db.selectFrom("accounts").select("password").execute();
    await db.destroy();
    await stopServer(started.child);

    expect(hashes).toHaveLength(2);
    expect(hashes[0]?.password).not.toBe(hashes[1]?.password);
    for (const file of readdirSync(folder)) {
      expect(readFileSync(join(folder, file)).includes(PASSWORD)).toBe(false);
    }
    expect(started.output.stdout + started.output.stderr).not.toContain(PASSWORD);
  });

  it("prints no session token or secret", async () => {
    const env = {
      port: "9205",
      databaseUrl: join(newFolder(), "db.sqlite"),
      betterAuthSecret: SECRET,
    };
    const started = await start(env);
    const browser = await signedInBrowser(started, env, "ana@example.com");
    await browser.signIn("ana@example.com", "a wrong password");
    await browser.signUp("ana@example.com", PASSWORD);

    const token = browser.cookies.get("better-auth.session_token")?.value;
    expect(token).toBeDefined();
    const output = started.output.stdout + started.output.stderr;
    expect(output).not.toContain(SECRET);
    expect(output).not.toContain(decodeURIComponent(token ?? "").split(".")[0]);
  });
});
