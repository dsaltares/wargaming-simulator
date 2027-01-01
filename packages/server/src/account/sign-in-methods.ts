import type { Kysely } from "kysely";
import type { Database } from "#/db/schema.ts";

// The router imports this file, so it must import nothing from Node either (design §3).

const PASSWORD_PROVIDER_ID = "credential";
const GOOGLE_PROVIDER_ID = "google";

export type SignInMethods = { password: boolean; google: boolean };

// req: account.google-disconnect
export async function signInMethodsOf(
  db: Kysely<Database>,
  userId: string,
): Promise<SignInMethods> {
  const rows = await db
    .selectFrom("accounts")
    .select("providerId")
    .where("userId", "=", userId)
    .execute();
  const providers = new Set(rows.map(({ providerId }) => providerId));
  return {
    password: providers.has(PASSWORD_PROVIDER_ID),
    google: providers.has(GOOGLE_PROVIDER_ID),
  };
}

// req: account.google-disconnect
/**
 * Deletes every Google row of the account, of which there are two when Google replaced the player's Google account
 * under the same address. Returns false, deleting nothing, when the account has no password.
 */
export function disconnectGoogle(db: Kysely<Database>, userId: string): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    if (!(await signInMethodsOf(trx, userId)).password) {
      return false;
    }
    await trx
      .deleteFrom("accounts")
      .where("userId", "=", userId)
      .where("providerId", "=", GOOGLE_PROVIDER_ID)
      .execute();
    return true;
  });
}
