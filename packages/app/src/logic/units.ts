import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

// req: measure.units-storage
export const UNITS_STORAGE_KEY = "wargaming.units";
export const UnitsSchema = z.enum(["in", "cm"]);
export type Units = z.infer<typeof UnitsSchema>;

const MM_PER_UNIT: Record<Units, number> = { in: 25.4, cm: 10 };
const SUFFIX: Record<Units, string> = { in: '"', cm: " cm" };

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
export function loadUnits(getStorage: () => Pick<Storage, "getItem">): Units {
  const text = readItem(getStorage);
  if (text === null) {
    return "in";
  }
  const result = decodeJson(UnitsSchema, text);
  return result.ok ? result.value : "in";
}

// req: measure.units-storage
export function saveUnits(getStorage: () => Pick<Storage, "setItem">, units: Units): void {
  try {
    getStorage().setItem(UNITS_STORAGE_KEY, encodeJson(UnitsSchema, units));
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
