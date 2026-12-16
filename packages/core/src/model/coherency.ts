import { standDistance } from "./distance.ts";
import type { Stand } from "./game-state.ts";
import type { Unit } from "./unit.ts";

const ALLOWANCE_MM = 0.01;

// req: state.coherency
/** Whether the unit is in coherency; `stands` holds at least the unit's stands. */
export function inCoherency(unit: Unit, stands: readonly Stand[]): boolean {
  const { formation } = unit;
  if (formation.type === "close-order") {
    return true;
  }
  const members = unitStands(unit, stands);
  return members.every((stand) => {
    const distances = members
      .filter((other) => other !== stand)
      .map((other) => standDistance(stand, other).distance);
    return (
      distances.length === 0 ||
      (distances.some((distance) => within(distance, formation.chain)) &&
        distances.every((distance) => within(distance, formation.spread)))
    );
  });
}

function within(distance: number, limit: number): boolean {
  return distance <= limit + ALLOWANCE_MM;
}

function unitStands(unit: Unit, stands: readonly Stand[]): Stand[] {
  const byId = new Map(stands.map((stand) => [stand.id, stand]));
  return unit.standIds.flatMap((id) => byId.get(id) ?? []);
}
