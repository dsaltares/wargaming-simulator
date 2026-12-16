import { unitCentre } from "@wargaming/core/model/formation.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { unitHolding } from "./selection.ts";
import { isOutOfCoherency } from "./unit-coherency.ts";

export type UnitLabel = { text: string; at: PlanePoint };

// req: unit.label
/** The label for the hovered stand's unit, over the unit's centre; null with nothing hovered. */
export function hoverLabel(state: GameState, standId: EntityId | null): UnitLabel | null {
  const unit = standId === null ? undefined : unitHolding(state, standId);
  if (unit === undefined) {
    return null;
  }
  const text = isOutOfCoherency(unit, state.stands) ? `${unit.name} — out of coherency` : unit.name;
  return { text, at: unitCentre(unit, state.stands) };
}
