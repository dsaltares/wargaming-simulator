import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { looseTokenName } from "./loose-catalog.ts";

export type LooseLabel = { text: string; at: PlanePoint };

// req: loose.label
/** The hovered loose token's name and number, over its centre; null with none hovered. */
export function looseLabel(state: GameState, looseId: EntityId | null): LooseLabel | null {
  const token = state.looseTokens?.find(({ id }) => id === looseId);
  return token === undefined ? null : { text: looseTokenName(token), at: token.position };
}
