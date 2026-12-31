import type { Kysely } from "kysely";
import { type Migration, Migrator } from "kysely/migration";
import * as accounts from "./migrations/001-accounts.ts";

export type NamedMigration = { name: string; up: (db: Kysely<unknown>) => Promise<void> };

export type MigrateResult =
  { ok: true; applied: string[] } | { ok: false; applied: string[]; message: string };

// req: server.migrate
/** Every migration, in order. Shipped migrations are never edited. */
export const MIGRATIONS: NamedMigration[] = [{ name: "001-accounts", up: accounts.up }];

// req: server.migrate
// req: server.migrate-failure
/** Applies the pending migrations in order; a failed one is undone, and the rest are left pending. */
export async function migrateToLatest<T>(
  db: Kysely<T>,
  migrations: NamedMigration[] = MIGRATIONS,
): Promise<MigrateResult> {
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(inTransactions(migrations)) },
  });
  const { error, results = [] } = await migrator.migrateToLatest();
  const applied = results.filter((r) => r.status === "Success").map((r) => r.migrationName);
  if (error === undefined) {
    return { ok: true, applied };
  }
  const failed = results.find((r) => r.status === "Error")?.migrationName;
  const reason = error instanceof Error ? error.message : String(error);
  const message =
    failed === undefined
      ? `Cannot migrate the database: ${reason}`
      : `Migration ${failed} failed: ${reason}`;
  return { ok: false, applied, message };
}

// Kysely doesn't undo a failed migration on SQLite (no transactional DDL), so each runs in its own.
function inTransactions(migrations: NamedMigration[]): Record<string, Migration> {
  return Object.fromEntries(
    migrations.map(({ name, up }) => [
      name,
      { up: (db: Kysely<unknown>) => db.transaction().execute((trx) => up(trx)) },
    ]),
  );
}
