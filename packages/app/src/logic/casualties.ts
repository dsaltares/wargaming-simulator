import type { StandsRemove } from "@wargaming/core/commands/stands-remove.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import type { Selection } from "./selection.ts";

const CASUALTY_KEY = "KeyX";

export type CasualtyKey = { code: string; ctrl: boolean; meta: boolean };

// req: unit.casualty, unit.casualties-dialog
/** The unit's last `count` stand IDs, in `standIds` order. */
export function casualtyIds(unit: Unit, count: number): EntityId[] {
  return count <= 0 ? [] : unit.standIds.slice(-count);
}

// req: unit.casualty, unit.casualties-dialog
/** The one `stands.remove` that takes the unit's last `count` stands. */
export function casualtiesCommand(unit: Unit, count: number): StandsRemove {
  return { type: "stands.remove", args: { standIds: casualtyIds(unit, count) } };
}

// req: unit.casualty
/**
 * The `stands.remove` of the selected unit's last stand for the key in the physical X position
 * (`KeyboardEvent.code`) without Ctrl or Cmd, when exactly one unit is selected; null otherwise.
 */
export function casualtyForKey(
  { code, ctrl, meta }: CasualtyKey,
  selection: Selection,
  state: GameState,
): StandsRemove | null {
  if (code !== CASUALTY_KEY || ctrl || meta) {
    return null;
  }
  if (selection.kind !== "units" || selection.ids.length !== 1) {
    return null;
  }
  const unit = state.units.find(({ id }) => id === selection.ids[0]);
  return unit === undefined ? null : casualtiesCommand(unit, 1);
}

export type CasualtiesFormResult = { error: string | null; count: number | null };

// req: unit.casualties-dialog
/** The Casualties field read as a whole number from 1 to the unit's stand count. */
export function casualtiesForm(text: string, standCount: number): CasualtiesFormResult {
  const value = /^[0-9]+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN;
  return value >= 1 && value <= standCount
    ? { error: null, count: value }
    : { error: `Enter a whole number from 1 to ${standCount}.`, count: null };
}
