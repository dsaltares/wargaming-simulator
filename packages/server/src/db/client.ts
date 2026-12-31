import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import SqLite from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import type { Database } from "./schema.ts";

export const IN_MEMORY = ":memory:";

// req: server.database
/** Opens the SQLite file at `path`, creating it and its folder if missing, or an in-memory database. */
export function openDatabase(path: string): Kysely<Database> {
  if (path !== IN_MEMORY) {
    mkdirSync(dirname(path), { recursive: true });
  }
  const sqlite = new SqLite(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  return new Kysely<Database>({ dialect: new SqliteDialect({ database: sqlite }) });
}
