import type { ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { sql } from "kysely";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import { runToExit, startServer, stopServer, temporaryFolder } from "./support/spawn-server.ts";

let running: ChildProcess | undefined;
const folders: string[] = [];

afterEach(async () => {
  if (running) {
    await stopServer(running);
    running = undefined;
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function databaseUrl(...path: string[]): string {
  const folder = temporaryFolder();
  folders.push(folder);
  return join(folder, ...path);
}

async function healthStatus(port: number): Promise<number | undefined> {
  try {
    return (await fetch(`http://localhost:${port}/api/health`)).status;
  } catch {
    return undefined;
  }
}

describe("migrations at start", () => {
  it("[server.migrate#before-listening] names the applied migrations before it listens", async () => {
    const started = await startServer({
      port: "9191",
      databaseUrl: databaseUrl("missing", "db.sqlite"),
    });
    running = started.child;

    const applied = started.stdout.indexOf("Applied migration 001-accounts");
    expect(applied).toBeGreaterThanOrEqual(0);
    expect(applied).toBeLessThan(started.stdout.indexOf("Listening on"));
  });

  it("[server.migrate-failure#newer] refuses a database from a newer version", async () => {
    const path = databaseUrl("db.sqlite");
    const db = openDatabase(path);
    await migrateToLatest(db);
    await sql`insert into kysely_migration (name, timestamp)
      values ('999-future', ${new Date().toISOString()})`.execute(db);
    await db.destroy();

    const { code, stdout, stderr } = await runToExit({ port: "9192", databaseUrl: path });

    expect(code).not.toBe(0);
    expect(stderr).toContain("999-future");
    expect(stdout).not.toContain("Listening on");
    expect(await healthStatus(9192)).toBeUndefined();
  });
});
