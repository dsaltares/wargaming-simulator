/** A player of the game, in the order they joined, and whether any of their connections follows it. */
export type PlayerPresence = { username: string; connected: boolean };

/** The part of a live game that presence needs. */
export type PresentGame = {
  players: { userId: string; username: string }[];
  followers: Set<{ userId: string; onPlayers: (players: PlayerPresence[]) => void }>;
  /** The players last sent, as text, to tell a change. */
  presence: string;
};

// req: online.presence
/** Sends the players to every follower if they changed since last sent, or else only to `newcomer`. */
export function announce(
  game: PresentGame,
  newcomer?: { onPlayers: (players: PlayerPresence[]) => void },
): void {
  const presence = presenceOf(game);
  const text = presence.map(({ username, connected }) => `${connected} ${username}`).join("\n");
  const changed = text !== game.presence;
  game.presence = text;
  if (changed) {
    for (const follower of game.followers) {
      follower.onPlayers(presence);
    }
  } else {
    newcomer?.onPlayers(presence);
  }
}

// req: online.presence
/** A player is connected while any of their connections follows the game. */
function presenceOf(game: PresentGame): PlayerPresence[] {
  const connected = new Set([...game.followers].map(({ userId }) => userId));
  return game.players.map(({ userId, username }) => ({
    username,
    connected: connected.has(userId),
  }));
}
