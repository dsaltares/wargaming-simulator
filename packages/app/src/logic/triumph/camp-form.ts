import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import { type Range, valueIn } from "#/logic/terrain-form.ts";
import { toWholeMm } from "#/logic/units.ts";

/** The camp's Width and Depth in MU, as typed. */
export type CampFormFields = { width: string; depth: string };

/** The camp the form describes: its kind and its base in whole mm. */
export type CampSpec = { camp: CampKindId; width: number; depth: number };

export type CampFormErrors = Partial<Record<keyof CampFormFields, string>>;

const WIDTH_RANGE: Range = { min: 4, max: 16 };
const DEPTH_RANGE: Range = { min: 1, max: 4 };
export const CAMP_WIDTH_ERROR = "Enter a width from 4 to 16 MU.";
export const CAMP_DEPTH_ERROR = "Enter a depth from 1 to 4 MU.";

// req: camp.fields
export const CAMP_FORM_DEFAULTS: CampFormFields = { width: "4.0", depth: "2.0" };

// req: camp.fields, camp.add
/** The Width and Depth errors, and the camp when there is none. */
export function readCampForm(
  camp: CampKindId,
  fields: CampFormFields,
): { errors: CampFormErrors; camp: CampSpec | null } {
  const width = valueIn(fields.width, WIDTH_RANGE);
  const depth = valueIn(fields.depth, DEPTH_RANGE);
  const errors: CampFormErrors = {
    ...(width === undefined ? { width: CAMP_WIDTH_ERROR } : {}),
    ...(depth === undefined ? { depth: CAMP_DEPTH_ERROR } : {}),
  };
  return width === undefined || depth === undefined
    ? { errors, camp: null }
    : { errors, camp: { camp, width: toWholeMm(width, "mu"), depth: toWholeMm(depth, "mu") } };
}
