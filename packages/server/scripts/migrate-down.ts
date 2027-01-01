import { readDatabasePath } from "#/config.ts";
import { openDatabase } from "#/db/client.ts";
import { migrateDown } from "#/db/migrator.ts";

// `yarn migrate:down`: undoes the last applied migration, to go back a version. The server never runs a `down`.
const database = openDatabase(readDatabasePath());
const result = await migrateDown(database);
await database.destroy();
if (!result.ok) {
  process.stderr.write(`${result.message}\n`);
  process.exit(1);
}
process.stdout.write(
  result.undone === null ? "No migration to undo.\n" : `Undid migration ${result.undone}\n`,
);
