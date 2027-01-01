import type { Kysely } from "kysely";
import cron from "node-cron";
import type { Database } from "#/db/schema.ts";
import { errorMessage } from "#/error-message.ts";

const ALONE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const EVERY_HOUR = "0 * * * *";

export type CleanUp = { stop: () => void };

export type CleanUpOptions = {
  db: Kysely<Database>;
  logError: (message: string) => void;
};

// req: lobby.clean-up
/** Deletes every game that has had a single player for 7 days or more. */
export async function deleteLonelyGames(db: Kysely<Database>): Promise<void> {
  const cutoff = new Date(Date.now() - ALONE_DAYS * DAY_MS).toISOString();
  await db.deleteFrom("games").where("aloneSince", "<=", cutoff).execute();
}

// req: lobby.clean-up
/** Runs `deleteLonelyGames` at the start of every hour (UTC) until stopped, logging a failure in one line. */
export function startCleanUp({ db, logError }: CleanUpOptions): CleanUp {
  const task = cron.schedule(
    EVERY_HOUR,
    async () => {
      try {
        await deleteLonelyGames(db);
      } catch (error) {
        logError(`The clean-up of lonely games failed: ${errorMessage(error)}`);
      }
    },
    { timezone: "UTC", noOverlap: true },
  );
  return { stop: () => void task.destroy() };
}
