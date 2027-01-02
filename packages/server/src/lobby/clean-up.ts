import type { Kysely } from "kysely";
import cron from "node-cron";
import type { Database } from "#/db/schema.ts";
import { errorMessage } from "#/error-message.ts";
import type { LiveGames } from "#/table/live-games.ts";
import { abandonGame, dueToAbandon } from "./results.ts";

const ALONE_DAYS = 7;
const PLAYED_ALONE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const EVERY_HOUR = "0 * * * *";

export type CleanUp = { stop: () => void };

export type CleanUpOptions = {
  db: Kysely<Database>;
  /** Told of each deleted game, to close its tables; abandons each game in its queue. */
  liveGames: Pick<LiveGames, "playersChanged" | "changeResult">;
  logError: (message: string) => void;
};

// req: lobby.clean-up
/**
 * Deletes every unfinished game that has had a single player for 7 days or more, or 90 if its table was ever changed,
 * and returns them. Their tables and logs go with them, through the cascade.
 */
export async function deleteLonelyGames(db: Kysely<Database>): Promise<string[]> {
  const rows = await db
    .deleteFrom("games")
    .where("id", "not in", (eb) => eb.selectFrom("gameResults").select("gameResults.gameId"))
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

// req: result.abandoned
/** Abandons each game that is due in its queue, where `abandonGame` checks it again; one that fails doesn't stop the rest. */
export async function abandonDueGames(
  db: Kysely<Database>,
  liveGames: Pick<LiveGames, "changeResult">,
  logError: (message: string) => void,
): Promise<void> {
  const due = await dueToAbandon(db).execute();
  for (const { id } of due) {
    try {
      await liveGames.changeResult(id, () => abandonGame(db, id), null);
    } catch (error) {
      logError(`Abandoning a game failed: ${errorMessage(error)}`);
    }
  }
}

// req: lobby.clean-up
// req: result.abandoned
/** Deletes the lonely games and abandons the due ones at the start of every hour (UTC) until stopped, each caught and logged apart. */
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
      try {
        await abandonDueGames(db, liveGames, logError);
      } catch (error) {
        logError(`The clean-up of abandoned games failed: ${errorMessage(error)}`);
      }
    },
    { timezone: "UTC", noOverlap: true },
  );
  return { stop: () => void task.destroy() };
}
