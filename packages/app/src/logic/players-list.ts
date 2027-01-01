import type { TablePlayer } from "./table-connection.ts";

export const PLAYERS_LIST_LABEL = "Players in this game";

export type PresenceMark = "connected" | "away";

/** The game's players as the server last sent them; `fresh` once sent since the table last connected. */
export type Presence = { players: readonly TablePlayer[]; fresh: boolean };

export type PlayerRow = { username: string; name: string; mark: PresenceMark };

export const NO_PRESENCE: Presence = { players: [], fresh: false };

// req: online.presence
/** The news of a follow that started again is old: nobody else shows as connected until the server speaks. */
export function presenceLost(presence: Presence): Presence {
  return presence.fresh ? { ...presence, fresh: false } : presence;
}

// req: online.presence
/**
 * Each player in the order they joined, "(you)" after `me`. Without fresh news only `me` can be
 * known to be connected, by this table's own connection.
 */
export function playerRows(
  { players, fresh }: Presence,
  { me, connected }: { me: string; connected: boolean },
): PlayerRow[] {
  return players.map(({ username, connected: serverSays }) => {
    const you = username === me;
    const isConnected = you ? connected : fresh && connected && serverSays;
    return {
      username,
      name: you ? `${username} (you)` : username,
      mark: isConnected ? "connected" : "away",
    };
  });
}
