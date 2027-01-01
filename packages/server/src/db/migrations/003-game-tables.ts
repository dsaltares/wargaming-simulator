import type { Kysely } from "kysely";

// req: online.persist
// req: online.log
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("gameTables")
    .addColumn("gameId", "text", (c) => c.primaryKey().references("games.id").onDelete("cascade"))
    .addColumn("baseState", "text", (c) => c.notNull())
    .addColumn("baseSeq", "integer", (c) => c.notNull())
    .addColumn("state", "text", (c) => c.notNull())
    .addColumn("stateHash", "text", (c) => c.notNull())
    .addColumn("seq", "integer", (c) => c.notNull())
    .execute();

  await db.schema
    .createTable("gameSteps")
    .addColumn("gameId", "text", (c) => c.notNull().references("games.id").onDelete("cascade"))
    .addColumn("seq", "integer", (c) => c.notNull())
    .addColumn("changeId", "text", (c) => c.notNull())
    .addColumn("change", "text", (c) => c.notNull())
    .addColumn("userId", "text", (c) => c.references("users.id").onDelete("set null"))
    .addColumn("acceptedAt", "text", (c) => c.notNull())
    .addColumn("hash", "text", (c) => c.notNull())
    .addPrimaryKeyConstraint("gameSteps_pk", ["gameId", "seq"])
    .addUniqueConstraint("gameSteps_changeId", ["gameId", "changeId"])
    .execute();
  await db.schema.createIndex("gameSteps_userId").on("gameSteps").column("userId").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("gameSteps").execute();
  await db.schema.dropTable("gameTables").execute();
}
