import type { Base } from "@wargaming/core/model/base.ts";
import { closeOrderMisfit, slotSize, slotSpan } from "@wargaming/core/model/formation.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Formation } from "@wargaming/core/model/unit.ts";
import type { GroupFormFields } from "./group-form.ts";
import { toWholeMm, type UnitsChoice } from "./units.ts";

export type FormationType = Formation["type"];

/** The Formation field with Files, Chain and Spread, as typed. */
export type FormationFormFields = {
  formation: FormationType;
  files: string;
  chain: string;
  spread: string;
};

export type UnitFormField = Exclude<keyof UnitFormFields, "player">;

export type UnitFormErrors = Partial<Record<UnitFormField, string>>;

export const NAME_ERROR = "Enter a name of 1 to 40 characters.";

export const STANDS_ERROR = "Enter a whole number from 1 to 100.";

export const SPREAD_BELOW_CHAIN_ERROR = "Spread must be at least the chain distance.";

export const MAX_NAME_LENGTH = 40;

export const MAX_STANDS = 100;

const DEFAULT_FILES = 5;

const MAX_DISTANCE: Record<UnitsChoice, number> = { in: 120, cm: 300 };

const MIN_DISTANCE = 0.1;

// req: unit.add-dialog, clip.stands
/** The skirmish coherency distances "Add unit" starts from, in whole mm. */
export const DEFAULT_SKIRMISH_MM = { chain: 25, spread: 229 } as const;

export const DEFAULT_COHERENCY: Record<UnitsChoice, { chain: string; spread: string }> = {
  in: { chain: "1", spread: "9" },
  cm: { chain: "2.5", spread: "22.9" },
};

// req: unit.formation-fields
/** The fields with `formation` chosen and Files reset to that formation's default. */
export function withFormation<F extends FormationFormFields>(
  fields: F,
  formation: FormationType,
  filesDefaults: Readonly<Record<FormationType, string>>,
): F {
  return { ...fields, formation, files: filesDefaults[formation] };
}

// req: unit.form-validation
export function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_NAME_LENGTH ? undefined : NAME_ERROR;
}

// req: unit.form-validation
/** Files must be from 1 to the stand count; unchecked while Stands is invalid. */
export function filesError(files: string, stands: string): string | undefined {
  const count = wholeNumberIn(stands, MAX_STANDS);
  return count === undefined ? undefined : filesErrorFor(files, { min: 1, max: count });
}

// req: unit.form-validation
// req: unit.files-range
export function filesErrorFor(files: string, { min, max }: FilesRange): string | undefined {
  const value = wholeNumberIn(files, max);
  return value === undefined || value < min
    ? `Enter a whole number from ${min} to ${max}.`
    : undefined;
}

export type FilesRange = { min: number; max: number };

// req: unit.files-range
/**
 * The Files close order allows: from the most files one stand spans to the sum of their spans.
 * Only meaningful when every base fits a slot (`closeOrderAllowed`).
 */
export function filesRange(stands: readonly Stand[]): FilesRange {
  const slot = slotSize(stands);
  const spans = stands.map(({ base }) => slotSpan(base, slot)?.files ?? 1);
  return { min: Math.max(...spans), max: spans.reduce((sum, files) => sum + files, 0) };
}

// req: unit.files-range
/** The default Files for close order: min(5, stands), raised to the widest stand's span. */
export function defaultFiles(stands: readonly Stand[]): string {
  const files = Math.min(DEFAULT_FILES, stands.length);
  return String(closeOrderAllowed(stands) ? Math.max(files, filesRange(stands).min) : files);
}

// req: unit.coherency-validation
export function distanceError(text: string, units: UnitsChoice): string | undefined {
  return distanceIn(text, units) === undefined
    ? `Enter a distance from ${MIN_DISTANCE} to ${MAX_DISTANCE[units]} ${units}.`
    : undefined;
}

// req: unit.coherency-validation
/** The errors of Chain and Spread, in the chosen measuring units. */
export function coherencyErrors(chain: string, spread: string, units: UnitsChoice): UnitFormErrors {
  const errors: UnitFormErrors = {
    chain: distanceError(chain, units),
    spread: distanceError(spread, units),
  };
  const chainValue = distanceIn(chain, units);
  const spreadValue = distanceIn(spread, units);
  if (chainValue !== undefined && spreadValue !== undefined && spreadValue < chainValue) {
    errors.spread = SPREAD_BELOW_CHAIN_ERROR;
  }
  return withoutUndefined(errors);
}

// req: unit.form-validation
// req: unit.formation-fields
export function formationErrors(fields: UnitFormFields, units: UnitsChoice): UnitFormErrors {
  const files = { files: filesError(fields.files, fields.stands) };
  return fields.formation === "close-order"
    ? files
    : { ...files, ...coherencyErrors(fields.chain, fields.spread, units) };
}

// req: unit.formation-fields
export function formationOf(fields: FormationFormFields, units: UnitsChoice): Formation {
  return fields.formation === "close-order"
    ? { type: "close-order", files: Number(fields.files) }
    : {
        type: "skirmish",
        chain: toWholeMm(Number(fields.chain), units),
        spread: toWholeMm(Number(fields.spread), units),
      };
}

// req: unit.mixed-bases
/** Whether the stands can form up: every base fills one slot or a whole block of slots. */
export function closeOrderAllowed(stands: readonly Stand[]): boolean {
  return !closeOrderMisfit(stands);
}

// req: unit.form-validation
// req: unit.mixed-bases
// req: unit.files-range
export function formationErrorsFor(
  fields: FormationFormFields,
  stands: readonly Stand[],
  units: UnitsChoice,
): UnitFormErrors {
  if (fields.formation === "skirmish") {
    return coherencyErrors(fields.chain, fields.spread, units);
  }
  return closeOrderAllowed(stands)
    ? { files: filesErrorFor(fields.files, filesRange(stands)) }
    : { formation: MIXED_BASES_MESSAGE };
}

/** The whole number from 1 to `max` that `text` holds, if it holds one. */
export function wholeNumberIn(text: string, max: number): number | undefined {
  if (!/^[0-9]+$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value >= 1 && value <= max ? value : undefined;
}

/** The distance with at most one decimal, within the units' range, that `text` holds. */
function distanceIn(text: string, units: UnitsChoice): number | undefined {
  if (!/^[0-9]+(\.[0-9])?$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value >= MIN_DISTANCE && value <= MAX_DISTANCE[units] ? value : undefined;
}

export function withoutUndefined(errors: UnitFormErrors): UnitFormErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as UnitFormErrors;
}

/** A unit form's fields as typed. `base` is a preset's base, or "custom" for the sizes. */
export type UnitFormFields = GroupFormFields & {
  player: Seat;
  base: Base | "custom";
  shape: CustomShape;
  width: string;
  depth: string;
  diameter: string;
  stands: string;
};

export const MIXED_BASES_MESSAGE =
  "Close order needs bases that fill one slot or a whole block of slots.";

export type CustomShape = Base["shape"];
