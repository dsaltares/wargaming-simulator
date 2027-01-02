import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import { type Exited, runMigrateDown, temporaryFolder } from "./support/spawn-server.ts";

const folders: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

async function migratedDatabase(): Promise<string> {
  const folder = temporaryFolder();
  folders.push(folder);
  const databaseUrl = join(folder, "db.sqlite");
  const db = openDatabase(databaseUrl);
  await migrateToLatest(db);
  await db.destroy();
  return databaseUrl;
}

describe("yarn migrate:down", () => {
  it("undoes the last applied migration each time and names it, then says there is nothing to undo", async () => {
    const databaseUrl = await migratedDatabase();

    const outputs: Exited[] = [];
    for (let run = 0; run < 6; run++) {
      outputs.push(await runMigrateDown({ databaseUrl }));
    }

    expect(outputs).toEqual([
      { code: 0, stdout: "Undid migration 005-game-results\n", stderr: "" },
      { code: 0, stdout: "Undid migration 004-google-accounts\n", stderr: "" },
      { code: 0, stdout: "Undid migration 003-game-tables\n", stderr: "" },
      { code: 0, stdout: "Undid migration 002-games\n", stderr: "" },
      { code: 0, stdout: "Undid migration 001-accounts\n", stderr: "" },
      { code: 0, stdout: "No migration to undo.\n", stderr: "" },
    ]);
  });
});
