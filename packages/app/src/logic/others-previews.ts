import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Preview, PreviewFeedback } from "@wargaming/core/shared/preview.ts";
import type { Held } from "./changed-entities.ts";

/** Another connection's drag: `from` tells connections apart, `by` is the player's username. */
export type OthersPreview = { from: string; by: string; preview: Preview };

/** The others' previews, in the order their drags began. */
export type OthersPreviews = readonly OthersPreview[];

export const NO_PREVIEWS: OthersPreviews = [];

type Placed = NonNullable<Preview["stands"]>[number];
type PlacedToken = NonNullable<Preview["looseTokens"]>[number];

/** What a table draws of one preview: the pieces it still moves, each with a label for `by`. */
export type DrawnPreview = {
  from: string;
  by: string;
  stands: readonly Placed[];
  terrain: readonly Placed[];
  looseTokens: readonly PlacedToken[];
  feedback?: PreviewFeedback;
};

// req: live.end
// req: live.drag
/** Keeps a connection's latest preview where its drag began, and forgets it when it ends. */
export function withPreview(
  previews: OthersPreviews,
  { from, by, preview }: { from: string; by: string; preview: Preview | null },
): OthersPreviews {
  if (preview === null) {
    const rest = previews.filter((other) => other.from !== from);
    return rest.length === previews.length ? previews : rest;
  }
  const next = { from, by, preview };
  return previews.some((other) => other.from === from)
    ? previews.map((other) => (other.from === from ? next : other))
    : [...previews, next];
}

type Taken = { stands: Set<EntityId>; terrain: Set<EntityId>; looseTokens: Set<EntityId> };

// req: live.same
// req: live.access
/**
 * What the table draws of the others' previews: pieces that are gone, held by one's own gesture, or
 * moved by an earlier preview are left out, and a preview left with nothing isn't drawn or labelled.
 */
export function drawnPreviews(
  state: GameState,
  previews: OthersPreviews,
  held: Held,
): DrawnPreview[] {
  const free: Taken = {
    stands: without(state.stands, held.stands),
    terrain: without(state.terrain, held.terrain),
    looseTokens: without(state.looseTokens ?? [], held.looseTokens),
  };
  return previews.flatMap((other) => {
    const drawn = drawnOf(other, free);
    return isEmpty(drawn) ? [] : [drawn];
  });
}

function without(
  pieces: readonly { id: EntityId }[],
  held: Iterable<EntityId> = [],
): Set<EntityId> {
  const free = new Set(pieces.map(({ id }) => id));
  for (const id of held) {
    free.delete(id);
  }
  return free;
}

function drawnOf({ from, by, preview }: OthersPreview, free: Taken): DrawnPreview {
  const drawn: DrawnPreview = {
    from,
    by,
    stands: take(preview.stands, free.stands),
    terrain: take(preview.terrain, free.terrain),
    looseTokens: take(preview.looseTokens, free.looseTokens),
  };
  return preview.feedback === undefined ? drawn : { ...drawn, feedback: preview.feedback };
}

/** The pieces that are still free, which this preview then takes. */
function take<T extends { id: EntityId }>(pieces: readonly T[] = [], free: Set<EntityId>): T[] {
  return pieces.filter(({ id }) => free.delete(id));
}

function isEmpty({ stands, terrain, looseTokens }: DrawnPreview): boolean {
  return stands.length === 0 && terrain.length === 0 && looseTokens.length === 0;
}
