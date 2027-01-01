import type { Kysely } from "kysely";

// req: account.google-match
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createIndex("accounts_providerId_accountId")
    .on("accounts")
    .columns(["providerId", "accountId"])
    .unique()
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex("accounts_providerId_accountId").execute();
}
