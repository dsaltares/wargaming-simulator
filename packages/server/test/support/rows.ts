import { encodeJson } from "@wargaming/core/codec.ts";
import { sql } from "kysely";
import { expect } from "vitest";
import { z } from "zod";
import type { TestApp } from "./test-app.ts";

/** Every row of every table, whatever tables the migrations made, as text. */
export async function everyRow(running: TestApp): Promise<string> {
  const tables = await sql<{ name: string }>`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
  `.execute(running.db);
  const rows = await Promise.all(
    tables.rows.map(
      async ({ name }) => (await sql`SELECT * FROM ${sql.table(name)}`.execute(running.db)).rows,
    ),
  );
  expect(tables.rows.map(({ name }) => name)).toEqual(
    expect.arrayContaining(["users", "sessions", "accounts", "verifications"]),
  );
  return encodeJson(z.unknown(), rows);
}
