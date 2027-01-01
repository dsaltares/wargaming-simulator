import type { Kysely } from "kysely";
import cron from "node-cron";
import type { Database } from "#/db/schema.ts";
import { errorMessage } from "#/error-message.ts";
import type { LiveGames } from "#/table/live-games.ts";

const ALONE_DAYS = 7;
const PLAYED_ALONE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const EVERY_HOUR = "0 * * * *";

export type CleanUp = { stop: () => void };

export type CleanUpOptions = {
  db: Kysely<Database>;
  /** Told of each deleted game, to close its tables. */
  liveGames: Pick<LiveGames, "playersChanged">;
  logError: (message: string) => void;
};

// req: lobby.clean-up
/**
 * Deletes every game that has had a single player for 7 days or more, or 90 if its table was ever changed, and
 * returns them. Their tables and logs go with them, through the cascade.
 */
export async function deleteLonelyGames(db: Kysely<Database>): Promise<string[]> {
  const rows = await db
    .deleteFrom("games")
    .where(({ eb, and, or, not, exists, selectFrom }) =>
      or([
        eb("aloneSince", "<=", daysAgo(PLAYED_ALONE_DAYS)),
        and([
          eb("aloneSince", "<=", daysAgo(ALONE_DAYS)),
          not(
            exists(
              selectFrom("gameTables")
                .select("gameId")
                .whereRef("gameTables.gameId", "=", "games.id")
                .where("gameTables.seq", ">", 0),
            ),
          ),
        ]),
      ]),
    )
    .returning("id")
    .execute();
  return rows.map(({ id }) => id);
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

// req: lobby.clean-up
/** Runs `deleteLonelyGames` at the start of every hour (UTC) until stopped, logging a failure in one line. */
// req: online.access
export function startCleanUp({ db, liveGames, logError }: CleanUpOptions): CleanUp {
  const task = cron.schedule(
    EVERY_HOUR,
    async () => {
      try {
        const deleted = await deleteLonelyGames(db);
        await Promise.all(deleted.map((gameId) => liveGames.playersChanged(gameId)));
      } catch (error) {
        logError(`The clean-up of lonely games failed: ${errorMessage(error)}`);
      }
    },
    { timezone: "UTC", noOverlap: true },
  );
  return { stop: () => void task.destroy() };
}
