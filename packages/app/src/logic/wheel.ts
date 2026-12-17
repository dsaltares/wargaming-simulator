import { axesAt, unitFacing, unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { add, scale } from "@wargaming/core/model/vector.ts";
import { wheelFrame } from "@wargaming/core/model/wheel.ts";
import { HANDLE_REACH, type HandlePose } from "./rotate.ts";
import type { Selection } from "./selection.ts";

/** A wheel with the wheel handles, as plain view state: never part of the game state. */
export type WheelState = { kind: "idle" };

export const IDLE_WHEEL: WheelState = { kind: "idle" };

// req: wheel.handles
/** The selected unit IDs when only units are selected and all face the same way; else none. */
export function wheelTarget(selection: Selection, game: GameState): readonly EntityId[] {
  if (selection.kind !== "units") {
    return [];
  }
  const units = selection.ids.map((id) => game.units.find((unit) => unit.id === id));
  const facings = new Set(
    units.map((unit) =>
      unit === undefined || isEmpty(unit, game) ? undefined : facing(unit, game),
    ),
  );
  return facings.size === 1 && !facings.has(undefined) ? selection.ids : [];
}

// req: wheel.handles
/**
 * The left and right wheel handles: each rear corner of the units' wheel frame, 15 mm behind it
 * along their facing and 15 mm out to its side.
 */
export function wheelHandlePoses(game: GameState, unitIds: readonly EntityId[]): HandlePose[] {
  const units = game.units.filter((unit) => unitIds.includes(unit.id));
  const [first] = units;
  if (first === undefined) {
    return [];
  }
  const unitsFacing = facing(first, game);
  const { forward, right } = axesAt(unitsFacing);
  const frame = wheelFrame(units, game.stands);
  const behind = (corner: PlanePoint, out: number): HandlePose => ({
    centre: add(add(corner, scale(forward, -HANDLE_REACH)), scale(right, out * HANDLE_REACH)),
    facing: unitsFacing,
  });
  return [behind(frame.rearLeft, -1), behind(frame.rearRight, 1)];
}

function isEmpty(unit: Unit, game: GameState): boolean {
  return unitStands(unit, game.stands).length === 0;
}

function facing(unit: Unit, game: GameState): number {
  return unitFacing(unit, game.stands);
}
