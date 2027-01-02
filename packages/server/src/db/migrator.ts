import type { Kysely } from "kysely";
import { type Migration, type MigrationResult, Migrator } from "kysely/migration";
import * as accounts from "./migrations/001-accounts.ts";
import * as games from "./migrations/002-games.ts";
import * as gameTables from "./migrations/003-game-tables.ts";
import * as googleAccounts from "./migrations/004-google-accounts.ts";
import * as gameResults from "./migrations/005-game-results.ts";

type Step = (db: Kysely<unknown>) => Promise<void>;

export type NamedMigration = { name: string; up: Step; down: Step };

export type MigrateResult =
  { ok: true; applied: string[] } | { ok: false; applied: string[]; message: string };

export type MigrateDownResult =
  { ok: true; undone: string | null } | { ok: false; message: string };

// req: server.migrate
/** Every migration, in order. Shipped migrations are never edited. */
export const MIGRATIONS: NamedMigration[] = [
  { name: "001-accounts", up: accounts.up, down: accounts.down },
  { name: "002-games", up: games.up, down: games.down },
  { name: "003-game-tables", up: gameTables.up, down: gameTables.down },
  { name: "004-google-accounts", up: googleAccounts.up, down: googleAccounts.down },
  { name: "005-game-results", up: gameResults.up, down: gameResults.down },
];

// req: server.migrate
// req: server.migrate-failure
/** Applies the pending migrations in order; a failed one is undone, and the rest are left pending. */
export async function migrateToLatest<T>(
  db: Kysely<T>,
  migrations: NamedMigration[] = MIGRATIONS,
): Promise<MigrateResult> {
  const { error, results = [] } = await migratorOf(db, migrations).migrateToLatest();
  const applied = results.filter((r) => r.status === "Success").map((r) => r.migrationName);
  if (error === undefined) {
    return { ok: true, applied };
  }
  return { ok: false, applied, message: failureMessage("failed", error, results) };
}

/** Undoes the last applied migration, for `yarn migrate:down`; a `down` that fails changes nothing. */
export async function migrateDown<T>(
  db: Kysely<T>,
  migrations: NamedMigration[] = MIGRATIONS,
): Promise<MigrateDownResult> {
  const { error, results = [] } = await migratorOf(db, migrations).migrateDown();
  if (error === undefined) {
    return { ok: true, undone: results.find((r) => r.status === "Success")?.migrationName ?? null };
  }
  return { ok: false, message: failureMessage("could not be undone", error, results) };
}

function migratorOf<T>(db: Kysely<T>, migrations: NamedMigration[]): Migrator {
  return new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(inTransactions(migrations)) },
  });
}

function failureMessage(verb: string, error: unknown, results: MigrationResult[]): string {
  const failed = results.find((r) => r.status === "Error")?.migrationName;
  const reason = error instanceof Error ? error.message : String(error);
  return failed === undefined
    ? `Cannot migrate the database: ${reason}`
    : `Migration ${failed} ${verb}: ${reason}`;
}

// Kysely doesn't undo a failed migration on SQLite (no transactional DDL), so each step runs in its own.
function inTransactions(migrations: NamedMigration[]): Record<string, Migration> {
  const inTransaction = (step: Step) => (db: Kysely<unknown>) =>
    db.transaction().execute((trx) => step(trx));
  return Object.fromEntries(
    migrations.map(({ name, up, down }) => [
      name,
      { up: inTransaction(up), down: inTransaction(down) },
    ]),
  );
}
