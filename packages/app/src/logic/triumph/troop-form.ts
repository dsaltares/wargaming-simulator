import type { Troop, TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { wholeNumberIn } from "#/logic/unit-form.ts";
import { TROOPS } from "./troops.ts";

/** The Triumph! "Add unit" fields as typed. */
export type TroopFormFields = { type: TroopTypeId; stands: string; general: boolean };

/** The troops the form describes: `count` stands of `type`, the first the general if `general`. */
export type TroopSpec = { type: TroopTypeId; count: number; general: boolean };

export type TroopFormResult = { error: string | undefined; troops: TroopSpec | null };

export const MAX_TROOP_STANDS = 24;
export const TROOP_STANDS_ERROR = `Enter a whole number from 1 to ${MAX_TROOP_STANDS}.`;

// req: pack.add-unit
/** The fields before anything is chosen: the pack's first type, 1 stand, no general. */
export function troopFormDefaults(troops: readonly TroopTypeId[]): TroopFormFields {
  const [first] = troops;
  if (first === undefined) {
    throw new Error("No troop types");
  }
  return { type: first, stands: "1", general: false };
}

// req: pack.add-unit
/** The Stands error, and the troops when there is none. */
export function readTroopForm(fields: TroopFormFields): TroopFormResult {
  const count = wholeNumberIn(fields.stands, MAX_TROOP_STANDS);
  return count === undefined
    ? { error: TROOP_STANDS_ERROR, troops: null }
    : { error: undefined, troops: { type: fields.type, count, general: fields.general } };
}

// req: troop.preview
/** The troop whose art the preview shows. */
export function previewTroop({ type, general }: TroopFormFields): Troop {
  return general ? { type, general } : { type };
}

// req: troop.preview
/** The type's name, followed by ", general" for the general's art. */
export function troopArtAlt(troop: Troop): string {
  const { name } = TROOPS[troop.type];
  return troop.general === true ? `${name}, general` : name;
}
