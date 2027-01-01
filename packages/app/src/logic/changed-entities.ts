import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

export type ChangedEntities = {
  stands: ReadonlySet<EntityId>;
  terrain: ReadonlySet<EntityId>;
  looseTokens: ReadonlySet<EntityId>;
};

// req: online.interrupt
/** What a step moved, turned, changed or removed: each entity of `before` that `after` holds by another reference or not at all. */
export function changedEntities(before: GameState, after: GameState): ChangedEntities {
  return {
    stands: changedOf(before.stands, after.stands),
    terrain: changedOf(before.terrain, after.terrain),
    looseTokens: changedOf(before.looseTokens ?? [], after.looseTokens ?? []),
  };
}

/** The entities a drag or turn would move or turn. */
export type Held = {
  stands?: Iterable<EntityId>;
  terrain?: Iterable<EntityId>;
  looseTokens?: Iterable<EntityId>;
};

export const NOTHING_HELD: Held = {};

// req: online.interrupt
/** Whether another player's step changed anything that a drag or turn holds: it then ends. */
export function isInterrupted(held: Held, changed: ChangedEntities): boolean {
  return (
    anyOf(held.stands, changed.stands) ||
    anyOf(held.terrain, changed.terrain) ||
    anyOf(held.looseTokens, changed.looseTokens)
  );
}

function anyOf(held: Iterable<EntityId> = [], changed: ReadonlySet<EntityId>): boolean {
  return [...held].some((id) => changed.has(id));
}

export function isNothingChanged({ stands, terrain, looseTokens }: ChangedEntities): boolean {
  return stands.size === 0 && terrain.size === 0 && looseTokens.size === 0;
}

function changedOf<T extends { id: EntityId }>(
  before: readonly T[],
  after: readonly T[],
): Set<EntityId> {
  const now = new Map(after.map((entity) => [entity.id, entity]));
  return new Set(before.filter((entity) => now.get(entity.id) !== entity).map(({ id }) => id));
}
