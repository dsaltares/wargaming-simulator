import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { Kysely, Transaction } from "kysely";
import { isProduction, readDatabasePath } from "#/config.ts";
import { openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";

// `yarn seed`: two confirmed accounts to try accounts locally. Developer tooling, so the server never imports it.
type SeedAccount = { email: string; username: string };

const ACCOUNTS: readonly SeedAccount[] = [
  { email: "ana@example.com", username: "Ana" },
  { email: "bo@example.com", username: "Bo" },
];
/** The shortest password the rules allow. */
const PASSWORD = "password1234";
const CREDENTIAL_PROVIDER = "credential";

if (isProduction()) {
  process.stderr.write("yarn seed refuses to run with NODE_ENV=production.\n");
  process.exit(1);
}

const database = openDatabase(readDatabasePath());
const failure = await seed(database);
await database.destroy();
if (failure !== undefined) {
  process.stderr.write(`${failure}\n`);
  process.exit(1);
}
process.stdout.write(`Accounts ready, each with the password ${PASSWORD}:\n`);
for (const { email, username } of ACCOUNTS) {
  process.stdout.write(`  ${email}  ${username}\n`);
}

/** Migrates, then restores both accounts in one transaction; the reason it can't, if any. */
async function seed(db: Kysely<Database>): Promise<string | undefined> {
  const migrated = await migrateToLatest(db);
  if (!migrated.ok) {
    return migrated.message;
  }
  return await db.transaction().execute(async (trx) => {
    const taken = await takenUsernames(trx);
    if (taken.length > 0) {
      return taken.join("\n");
    }
    for (const account of ACCOUNTS) {
      await restore(trx, account);
    }
    return undefined;
  });
}

async function takenUsernames(trx: Transaction<Database>): Promise<string[]> {
  const holders = await trx
    .selectFrom("users")
    .select(["email", "username"])
    .where(
      "username",
      "in",
      ACCOUNTS.map(({ username }) => username),
    )
    .execute();
  return ACCOUNTS.flatMap(({ email, username }) =>
    holders
      .filter((holder) => holder.username?.toLowerCase() === username.toLowerCase())
      .filter((holder) => holder.email !== email)
      .map((holder) => `The username ${username} belongs to another account, ${holder.email}.`),
  );
}

async function restore(trx: Transaction<Database>, account: SeedAccount): Promise<void> {
  const userId = await restoreUser(trx, account);
  await restorePassword(trx, userId);
}

async function restoreUser(trx: Transaction<Database>, { email, username }: SeedAccount) {
  const now = new Date().toISOString();
  const user = await trx
    .selectFrom("users")
    .select(["id", "emailVerified", "username"])
    .where("email", "=", email)
    .executeTakeFirst();
  if (user === undefined) {
    const id = randomUUID();
    await trx
      .insertInto("users")
      .values({ id, name: "", email, emailVerified: 1, username, createdAt: now, updatedAt: now })
      .execute();
    return id;
  }
  if (user.emailVerified !== 1 || user.username !== username) {
    await trx
      .updateTable("users")
      .set({ emailVerified: 1, username, updatedAt: now })
      .where("id", "=", user.id)
      .execute();
  }
  return user.id;
}

async function restorePassword(trx: Transaction<Database>, userId: string): Promise<void> {
  const credential = await trx
    .selectFrom("accounts")
    .select(["id", "password"])
    .where("userId", "=", userId)
    .where("providerId", "=", CREDENTIAL_PROVIDER)
    .executeTakeFirst();
  if (
    credential?.password &&
    (await verifyPassword({ hash: credential.password, password: PASSWORD }))
  ) {
    return;
  }
  const now = new Date().toISOString();
  const password = await hashPassword(PASSWORD);
  if (credential === undefined) {
    await trx
      .insertInto("accounts")
      .values({
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: CREDENTIAL_PROVIDER,
        password,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    return;
  }
  await trx
    .updateTable("accounts")
    .set({ password, updatedAt: now })
    .where("id", "=", credential.id)
    .execute();
}
