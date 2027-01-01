import type { Kysely } from "kysely";

// req: lobby.persist
// req: lobby.name
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("games")
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("game", "text", (c) => c.notNull())
    .addColumn("name", "text")
    .addColumn("seats", "integer", (c) => c.notNull())
    .addColumn("passwordHash", "text")
    .addColumn("inviteToken", "text", (c) => c.notNull())
    .addColumn("createdAt", "text", (c) => c.notNull())
    .addColumn("aloneSince", "text")
    .execute();

  await db.schema
    .createTable("gamePlayers")
    .addColumn("gameId", "text", (c) => c.notNull().references("games.id").onDelete("cascade"))
    .addColumn("userId", "text", (c) => c.notNull().references("users.id").onDelete("cascade"))
    .addColumn("joinedAt", "text", (c) => c.notNull())
    .addPrimaryKeyConstraint("gamePlayers_pk", ["gameId", "userId"])
    .execute();
  await db.schema.createIndex("gamePlayers_userId").on("gamePlayers").column("userId").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("gamePlayers").execute();
  await db.schema.dropTable("games").execute();
}
