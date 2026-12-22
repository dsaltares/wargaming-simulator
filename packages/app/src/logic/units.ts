import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

// req: measure.units-storage
export const UNITS_STORAGE_KEY = "wargaming.units";
export const UnitsChoice = z.enum(["in", "cm"]);
/** The units a player can choose and store: inches or centimetres. */
export type UnitsChoice = z.infer<typeof UnitsChoice>;
// req: pack.units
/** The units distances are shown in: the player's choice, or MU where the pack fixes it. */
export type Units = UnitsChoice | "mu";

const MM_PER_UNIT: Record<Units, number> = { in: 25.4, cm: 10, mu: 20 };
const SUFFIX: Record<Units, string> = { in: '"', cm: " cm", mu: " MU" };

// req: wheel.snap
/** The length of one unit, in mm. */
export function unitMm(units: Units): number {
  return MM_PER_UNIT[units];
}

// req: unit.formation-fields
/** A distance in the units, as whole mm rounded with Math.round. */
export function toWholeMm(distance: number, units: Units): number {
  return Math.round(distance * MM_PER_UNIT[units]);
}

// req: unit.formation-dialog
/** A distance in mm, in the units rounded to tenths. */
export function toTenths(mm: number, units: Units): number {
  return Math.round((mm / MM_PER_UNIT[units]) * 10) / 10;
}

// req: measure.format
export function formatDistance(mm: number, units: Units): string {
  return toTenths(mm, units).toFixed(1) + SUFFIX[units];
}

// req: measure.units-storage
/** The saved units; a missing, unreadable or unrecognised value means inches. */
export function loadUnits(getStorage: () => Pick<Storage, "getItem">): UnitsChoice {
  const text = readItem(getStorage);
  if (text === null) {
    return "in";
  }
  const result = decodeJson(UnitsChoice, text);
  return result.ok ? result.value : "in";
}

// req: measure.units-storage
export function saveUnits(getStorage: () => Pick<Storage, "setItem">, units: UnitsChoice): void {
  try {
    getStorage().setItem(UNITS_STORAGE_KEY, encodeJson(UnitsChoice, units));
  } catch {
    // Storage can be full or disabled; the choice still applies for this visit.
  }
}

function readItem(getStorage: () => Pick<Storage, "getItem">): string | null {
  try {
    return getStorage().getItem(UNITS_STORAGE_KEY);
  } catch {
    return null;
  }
}
