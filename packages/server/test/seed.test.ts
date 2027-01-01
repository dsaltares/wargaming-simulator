import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "#/db/client.ts";
import { Browser } from "#test/support/browser.ts";
import {
  runSeed,
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";

const PASSWORD = "password1234";
const PORT = "9211";
const ACCOUNTS = [
  { email: "ana@example.com", username: "Ana" },
  { email: "bo@example.com", username: "Bo" },
];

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

function newDatabaseUrl(): string {
  const folder = temporaryFolder();
  folders.push(folder);
  return join(folder, "db.sqlite");
}

async function seeded(): Promise<string> {
  const databaseUrl = newDatabaseUrl();
  const { code, stderr } = await runSeed({ databaseUrl });
  expect(stderr).toBe("");
  expect(code).toBe(0);
  return databaseUrl;
}

async function stored(databaseUrl: string) {
  const db = openDatabase(databaseUrl);
  try {
    const users = await db.selectFrom("users").selectAll().orderBy("email").execute();
    const accounts = await db.selectFrom("accounts").selectAll().orderBy("userId").execute();
    return { users, accounts };
  } finally {
    await db.destroy();
  }
}

async function change(
  databaseUrl: string,
  edit: (db: ReturnType<typeof openDatabase>) => Promise<unknown>,
) {
  const db = openDatabase(databaseUrl);
  try {
    await edit(db);
  } finally {
    await db.destroy();
  }
}

async function signsIn(email: string, username: string): Promise<void> {
  const browser = new Browser(`http://localhost:${PORT}`);
  expect((await browser.signIn(email, PASSWORD)).status).toBe(200);
  expect(await browser.user()).toMatchObject({ email, username, emailVerified: true });
}

// Each test starts the seed or a server as its own process, which takes more than 5 s on a loaded machine.
describe("yarn seed", { timeout: 30_000 }, () => {
  it("makes two confirmed accounts that sign in, prints them, and changes nothing a second time", async () => {
    const databaseUrl = newDatabaseUrl();
    const first = await runSeed({ databaseUrl });
    const before = await stored(databaseUrl);
    running = await startServer({ port: PORT, databaseUrl });

    const second = await runSeed({ databaseUrl });

    for (const { email, username } of ACCOUNTS) {
      expect(first.stdout).toContain(email);
      expect(first.stdout).toContain(username);
      await signsIn(email, username);
    }
    expect(first.stdout).toContain(PASSWORD);
    expect(second.code).toBe(0);
    expect(await stored(databaseUrl)).toEqual(before);
    expect(running.output.stdout).not.toContain("Email to");
  });

  it("restores an account whose password and username changed, and one that was deleted", async () => {
    const databaseUrl = await seeded();
    const otherHash = await hashPassword("another password");
    await change(databaseUrl, async (db) => {
      const ana = await db
        .selectFrom("users")
        .select("id")
        .where("email", "=", "ana@example.com")
        .executeTakeFirstOrThrow();
      await db.updateTable("users").set({ username: "Ann" }).where("id", "=", ana.id).execute();
      await db
        .updateTable("accounts")
        .set({ password: otherHash })
        .where("userId", "=", ana.id)
        .execute();
      await db.deleteFrom("users").where("email", "=", "bo@example.com").execute();
    });

    const { code } = await runSeed({ databaseUrl });
    running = await startServer({ port: PORT, databaseUrl });

    expect(code).toBe(0);
    for (const { email, username } of ACCOUNTS) {
      await signsIn(email, username);
    }
  });

  it("touches no other account", async () => {
    const databaseUrl = await seeded();
    const now = new Date().toISOString();
    const cy = {
      id: "cy",
      name: "",
      email: "cy@example.com",
      emailVerified: 0,
      username: "Cy",
      createdAt: now,
      updatedAt: now,
    };
    await change(databaseUrl, (db) => db.insertInto("users").values(cy).execute());

    await runSeed({ databaseUrl });

    const { users } = await stored(databaseUrl);
    expect(users.find(({ email }) => email === "cy@example.com")).toEqual({ ...cy, image: null });
  });

  it("fails, naming it, when another account holds one of the usernames", async () => {
    const databaseUrl = await seeded();
    await change(databaseUrl, async (db) => {
      await db
        .updateTable("users")
        .set({ username: "Ann" })
        .where("email", "=", "ana@example.com")
        .execute();
      await db
        .updateTable("users")
        .set({ username: "ana" })
        .where("email", "=", "bo@example.com")
        .execute();
    });

    const { code, stderr } = await runSeed({ databaseUrl });

    expect(code).not.toBe(0);
    expect(stderr).toContain("Ana");
    expect(stderr).toContain("bo@example.com");
    const { users } = await stored(databaseUrl);
    expect(users.map(({ username }) => username)).toEqual(["Ann", "ana"]);
  });

  it("refuses to run with NODE_ENV=production, creating no file", async () => {
    const databaseUrl = newDatabaseUrl();

    const { code, stderr } = await runSeed({ databaseUrl, nodeEnv: "production" });

    expect(code).not.toBe(0);
    expect(stderr).toContain("NODE_ENV=production");
    expect(existsSync(databaseUrl)).toBe(false);
    expect(readdirSync(join(databaseUrl, ".."))).toEqual([]);
  });
});
