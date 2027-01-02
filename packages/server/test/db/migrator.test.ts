import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { MIGRATIONS, migrateDown, migrateToLatest, type NamedMigration } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import { insertGame } from "#test/support/lobby.ts";

let db: Kysely<Database>;

beforeEach(() => {
  db = openDatabase(IN_MEMORY);
});

afterEach(async () => {
  await db.destroy();
});

function createTable(name: string): NamedMigration {
  return {
    name: `create-${name}`,
    up: async (trx) => {
      await trx.schema.createTable(name).addColumn("id", "integer").execute();
    },
    down: async (trx) => {
      await trx.schema.dropTable(name).execute();
    },
  };
}

async function tableNames(): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`
    select name from sqlite_master where type = 'table' order by name`.execute(db);
  return rows.map((row) => row.name);
}

describe("migrations", () => {
  it("[server.migrate#pending] applies only the missing migrations, in order, and keeps the data", async () => {
    const [first, second, third] = [createTable("a"), createTable("b"), createTable("c")];
    await migrateToLatest(db, [first]);
    await sql`insert into a (id) values (7)`.execute(db);

    const once = await migrateToLatest(db, [first, second, third]);
    const twice = await migrateToLatest(db, [first, second, third]);

    expect(once).toEqual({ ok: true, applied: ["create-b", "create-c"] });
    expect(twice).toEqual({ ok: true, applied: [] });
    const { rows } = await sql<{ id: number }>`select id from a`.execute(db);
    expect(rows).toEqual([{ id: 7 }]);
  });

  it("[server.migrate-failure#undone] undoes a failed migration and keeps the ones before it", async () => {
    const failing: NamedMigration = {
      name: "create-broken",
      up: async (trx) => {
        await trx.schema.createTable("broken").addColumn("id", "integer").execute();
        throw new Error("no space left");
      },
      down: async () => {},
    };

    const result = await migrateToLatest(db, [createTable("a"), failing]);

    expect(result).toEqual({
      ok: false,
      applied: ["create-a"],
      message: "Migration create-broken failed: no space left",
    });
    const tables = await tableNames();
    expect(tables).toContain("a");
    expect(tables).not.toContain("broken");
    const again = await migrateToLatest(db, [createTable("a")]);
    expect(again).toEqual({ ok: true, applied: [] });
  });

  it("creates the accounts', the games' and the tables' tables on a new database", async () => {
    const result = await migrateToLatest(db, MIGRATIONS);

    expect(result).toEqual({ ok: true, applied: MIGRATIONS.map(({ name }) => name) });
    expect(await tableNames()).toEqual(
      expect.arrayContaining([
        "accounts",
        "sessions",
        "users",
        "verifications",
        "games",
        "gamePlayers",
        "gameTables",
        "gameSteps",
      ]),
    );
  });

  it("migrates a database that already has accounts, and keeps them", async () => {
    await migrateToLatest(db, MIGRATIONS.slice(0, 1));
    await insertAna();

    const result = await migrateToLatest(db, MIGRATIONS);

    expect(result).toEqual({
      ok: true,
      applied: ["002-games", "003-game-tables", "004-google-accounts", "005-game-results"],
    });
    expect(await db.selectFrom("users").select("username").execute()).toEqual([
      { username: "Ana" },
    ]);
    expect(await tableNames()).toEqual(expect.arrayContaining(["games", "gamePlayers"]));
  });
});

/** Every table and index the migrations made, with the SQL that made it. */
async function schema(): Promise<string[]> {
  const { rows } = await sql<{ sql: string | null; name: string }>`
    select name, sql from sqlite_master
    where name not like 'sqlite_%' and name not like 'kysely_%' order by name`.execute(db);
  return rows.map((row) => `${row.name}: ${row.sql}`);
}

async function insertAna(): Promise<void> {
  const now = new Date().toISOString();
  await db
    .insertInto("users")
    .values({
      id: "ana",
      name: "",
      email: "ana@example.com",
      emailVerified: 1,
      username: "Ana",
      createdAt: now,
      updatedAt: now,
    })
    .execute();
}

describe("undoing migrations", () => {
  it("takes every migration up, down one by one, and up again, each down restoring the schema before its up", async () => {
    const before: string[][] = [];
    for (let count = 1; count <= MIGRATIONS.length; count++) {
      before.push(await schema());
      await migrateToLatest(db, MIGRATIONS.slice(0, count));
    }
    const latest = await schema();

    for (const migration of [...MIGRATIONS].reverse()) {
      expect(await migrateDown(db)).toEqual({ ok: true, undone: migration.name });
      expect(await schema()).toEqual(before[MIGRATIONS.indexOf(migration)]);
    }
    expect(await schema()).toEqual([]);

    expect(await migrateToLatest(db)).toEqual({
      ok: true,
      applied: MIGRATIONS.map(({ name }) => name),
    });
    expect(await schema()).toEqual(latest);
  });

  it("keeps the games when 005-game-results is undone, and when it is applied again", async () => {
    await migrateToLatest(db, MIGRATIONS.slice(0, 4));
    await insertAna();
    await insertGame(db, { id: "game-1", createdAt: new Date().toISOString() }, ["ana"]);
    expect(await migrateToLatest(db)).toEqual({ ok: true, applied: ["005-game-results"] });
    await db
      .insertInto("gameResults")
      .values({
        gameId: "game-1",
        outcome: "none",
        finishedAt: "2027-01-02T10:00:00.000Z",
        finishedBy: "ana",
      })
      .execute();

    expect(await migrateDown(db)).toEqual({ ok: true, undone: "005-game-results" });
    const games = await db.selectFrom("games").select("id").execute();
    expect(await migrateToLatest(db)).toEqual({ ok: true, applied: ["005-game-results"] });

    expect(games).toEqual([{ id: "game-1" }]);
    expect(await db.selectFrom("games").select(["id", "reopenedAt"]).execute()).toEqual([
      { id: "game-1", reopenedAt: null },
    ]);
    expect(await db.selectFrom("gamePlayers").select("userId").execute()).toEqual([
      { userId: "ana" },
    ]);
    expect(await db.selectFrom("gameResults").select("gameId").execute()).toEqual([]);
  });

  it("keeps the games when 003-game-tables is undone", async () => {
    await migrateToLatest(db, MIGRATIONS.slice(0, 3));
    await insertAna();
    await insertGame(db, { id: "game-1", createdAt: new Date().toISOString() }, ["ana"]);

    expect(await migrateDown(db)).toEqual({ ok: true, undone: "003-game-tables" });

    expect(await db.selectFrom("games").select("id").execute()).toEqual([{ id: "game-1" }]);
    expect(await db.selectFrom("gamePlayers").select("userId").execute()).toEqual([
      { userId: "ana" },
    ]);
    expect(await tableNames()).not.toContain("gameTables");
  });

  it("keeps the accounts when 002-games is undone", async () => {
    await migrateToLatest(db, MIGRATIONS.slice(0, 2));
    await insertAna();

    expect(await migrateDown(db)).toEqual({ ok: true, undone: "002-games" });

    expect(await db.selectFrom("users").select("username").execute()).toEqual([
      { username: "Ana" },
    ]);
    expect(await tableNames()).not.toContain("games");
  });

  it("says there is nothing to undo on a new database", async () => {
    expect(await migrateDown(db)).toEqual({ ok: true, undone: null });
  });

  it("changes nothing when a down fails, and names it", async () => {
    const failing: NamedMigration = {
      ...createTable("a"),
      down: async (trx) => {
        await trx.schema.dropTable("a").execute();
        throw new Error("disk I/O error");
      },
    };
    await migrateToLatest(db, [failing]);

    const result = await migrateDown(db, [failing]);

    expect(result).toEqual({
      ok: false,
      message: "Migration create-a could not be undone: disk I/O error",
    });
    expect(await tableNames()).toContain("a");
    expect(await migrateToLatest(db, [failing])).toEqual({ ok: true, applied: [] });
  });
});
