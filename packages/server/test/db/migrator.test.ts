import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { MIGRATIONS, migrateToLatest, type NamedMigration } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";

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

  it("[server.migrate#pending] creates the accounts tables on a new database", async () => {
    const result = await migrateToLatest(db, MIGRATIONS);

    expect(result).toEqual({ ok: true, applied: ["001-accounts"] });
    expect(await tableNames()).toEqual(
      expect.arrayContaining(["accounts", "sessions", "users", "verifications"]),
    );
  });
});
