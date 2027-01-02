import type { Preview } from "@wargaming/core/shared/preview.ts";

/** What a follower needs to share its drags and be shown the others'. */
export type PreviewFollower = {
  userId: string;
  /** The connection it follows over: each of its calls has the same one. */
  connection: object;
  /** Tells followers apart in what the others are sent. */
  id: string;
  /** Another follower's latest preview, or null once it ends; `by` is that player's username. */
  onPreview: (from: string, by: string, preview: Preview | null) => void;
};

type Shared = { by: string; preview: Preview };

/** Each follower's latest preview, in the order the drags began. */
export type Previews = Map<PreviewFollower, Shared>;

/** The part of a live game that previews need. */
export type PreviewedGame = {
  followers: Set<PreviewFollower>;
  players: { userId: string; username: string }[];
  previews: Previews;
};

// req: live.access
// req: live.drag
/**
 * Passes the preview of the connection's latest follower on to every follower of another connection, and keeps it for
 * those who come later. It replaces any the connection shared before. Without a follower it does nothing.
 */
export function sharePreview(game: PreviewedGame, connection: object, preview: Preview | null) {
  const from = [...game.followers].findLast((follower) => follower.connection === connection);
  const by = game.players.find(({ userId }) => userId === from?.userId)?.username;
  if (from === undefined || by === undefined) {
    return;
  }
  for (const stale of game.previews.keys()) {
    if (stale.connection === connection && (stale !== from || preview === null)) {
      dropPreview(game, stale);
    }
  }
  if (preview !== null) {
    game.previews.set(from, { by, preview });
    tellOthers(game, from, { by, preview });
  }
}

// req: live.drag
/** Gives a new follower the others' previews, in the order their drags began. */
export function givePreviews(game: PreviewedGame, newcomer: PreviewFollower) {
  for (const [from, { by, preview }] of game.previews) {
    if (from.connection !== newcomer.connection) {
      newcomer.onPreview(from.id, by, preview);
    }
  }
}

// req: live.end
/** Ends the follower's preview, if it has one, for everyone else. */
export function dropPreview(game: PreviewedGame, from: PreviewFollower) {
  const shared = game.previews.get(from);
  if (shared !== undefined) {
    game.previews.delete(from);
    tellOthers(game, from, { by: shared.by, preview: null });
  }
}

// req: live.access
/** Ends every preview: the game has a result. */
export function endPreviews(game: PreviewedGame) {
  for (const from of [...game.previews.keys()]) {
    dropPreview(game, from);
  }
}

function tellOthers(
  game: PreviewedGame,
  from: PreviewFollower,
  { by, preview }: { by: string; preview: Preview | null },
) {
  for (const follower of game.followers) {
    if (follower.connection !== from.connection) {
      follower.onPreview(from.id, by, preview);
    }
  }
}
