import { z } from "zod";
import { storedChoice } from "./browser-storage.ts";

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
export const { load: loadUnits, save: saveUnits } = storedChoice(
  UNITS_STORAGE_KEY,
  UnitsChoice,
  "in",
);
