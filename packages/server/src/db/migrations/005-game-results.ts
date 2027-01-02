import type { Kysely } from "kysely";

// req: result.server
// req: result.reopen
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("gameResults")
    .addColumn("gameId", "text", (c) => c.primaryKey().references("games.id").onDelete("cascade"))
    .addColumn("outcome", "text", (c) => c.notNull())
    .addColumn("finishedAt", "text", (c) => c.notNull())
    .addColumn("finishedBy", "text", (c) => c.references("users.id").onDelete("set null"))
    .execute();
  await db.schema
    .createIndex("gameResults_finishedAt")
    .on("gameResults")
    .column("finishedAt")
    .execute();

  await db.schema
    .createTable("gameResultPlayers")
    .addColumn("gameId", "text", (c) => c.notNull().references("games.id").onDelete("cascade"))
    .addColumn("position", "integer", (c) => c.notNull())
    .addColumn("userId", "text", (c) => c.references("users.id").onDelete("set null"))
    .addColumn("won", "integer", (c) => c.notNull())
    .addColumn("conceded", "integer", (c) => c.notNull())
    .addPrimaryKeyConstraint("gameResultPlayers_pk", ["gameId", "position"])
    .execute();
  await db.schema
    .createIndex("gameResultPlayers_userId")
    .on("gameResultPlayers")
    .column("userId")
    .execute();

  await db.schema.alterTable("games").addColumn("reopenedAt", "text").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable("games").dropColumn("reopenedAt").execute();
  await db.schema.dropTable("gameResultPlayers").execute();
  await db.schema.dropTable("gameResults").execute();
}
