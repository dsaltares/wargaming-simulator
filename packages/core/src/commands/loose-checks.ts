import type { GameState } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: loose.move
// req: loose.remove
/** `invalid-loose-list` for an empty list or a repeated ID, `loose-not-found` for an unknown one. */
export function checkLooseList(
  state: GameState,
  ids: readonly EntityId[],
): CommandResult | undefined {
  if (ids.length === 0 || new Set(ids).size !== ids.length) {
    return commandError("invalid-loose-list", "List each loose token once, and at least one");
  }
  const missing = ids.find((id) => !hasLooseToken(state, id));
  return missing === undefined ? undefined : looseNotFound(missing);
}

export function hasLooseToken(state: GameState, id: EntityId): boolean {
  return (state.looseTokens ?? []).some((token) => token.id === id);
}

export function looseNotFound(id: EntityId): CommandResult {
  return commandError("loose-not-found", `No loose token with ID ${id}`);
}
