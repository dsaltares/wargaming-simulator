import type { UnitAdd } from "@wargaming/core/commands/unit-add.ts";
import type { UnitGroup } from "@wargaming/core/commands/unit-group.ts";
import type { UnitReform } from "@wargaming/core/commands/unit-reform.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { roundMm, roundPosition } from "@wargaming/core/model/clamp.ts";
import {
  closeOrderLayout,
  closeOrderMisfit,
  slotSize,
  slotSpan,
  unitCentre,
} from "@wargaming/core/model/formation.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { staggeredLayout } from "@wargaming/core/model/stagger.ts";
import type { Face, Formation, Unit } from "@wargaming/core/model/unit.ts";
import { sub } from "@wargaming/core/model/vector.ts";
import { toTenths, toWholeMm, type UnitsChoice } from "./units.ts";

export type CustomShape = Base["shape"];
export type FormationType = Formation["type"];

/** The Formation field with Files, Chain and Spread, as typed. */
export type FormationFormFields = {
  formation: FormationType;
  files: string;
  chain: string;
  spread: string;
};

/** The Name and Formation fields, as typed: all a form over existing stands has. */
export type GroupFormFields = FormationFormFields & { name: string };

/** A unit form's fields as typed. `base` is a preset's base, or "custom" for the sizes. */
export type UnitFormFields = GroupFormFields & {
  base: Base | "custom";
  shape: CustomShape;
  width: string;
  depth: string;
  diameter: string;
  stands: string;
};

export type UnitFormField = keyof UnitFormFields;
export type UnitFormErrors = Partial<Record<UnitFormField, string>>;

/** A unit the form describes, in whole mm, with the Files it is laid out in. */
export type UnitSpec = {
  name: string;
  base: Base;
  count: number;
  formation: Formation;
  files: number;
};

export type UnitFormResult = { errors: UnitFormErrors; unit: UnitSpec | null };

/** A new unit made of stands already in the game. */
export type GroupSpec = { name: string; formation: Formation };

export type GroupFormResult = { errors: UnitFormErrors; group: GroupSpec | null };

/** The Reform fields as typed: the Formation fields, Face and "Redress the stands". */
export type ReformFormFields = FormationFormFields & { face: Face; redress: boolean };

/** A reform: the new formation, the face to turn to, and the Files to stagger the stands in. */
export type ReformSpec = { formation: Formation; face: Face; stagger?: number };

export type ReformFormResult = { errors: UnitFormErrors; reform: ReformSpec | null };

export type RenameFormResult = { errors: UnitFormErrors; name: string | null };

export const NAME_ERROR = "Enter a name of 1 to 40 characters.";
export const SIZE_ERROR = "Enter a whole number from 1 to 300.";
export const STANDS_ERROR = "Enter a whole number from 1 to 100.";
export const SPREAD_BELOW_CHAIN_ERROR = "Spread must be at least the chain distance.";
export const MIXED_BASES_MESSAGE =
  "Close order needs bases that fill one slot or a whole block of slots.";

export const MAX_NAME_LENGTH = 40;
const MAX_SIZE_MM = 300;
const MAX_STANDS = 100;
const DEFAULT_FILES = 5;
const REDRESS_FILES = 3;
const MAX_DISTANCE: Record<UnitsChoice, number> = { in: 120, cm: 300 };
const MIN_DISTANCE = 0.1;
// req: unit.add-dialog, clip.stands
/** The skirmish coherency distances "Add unit" starts from, in whole mm. */
export const DEFAULT_SKIRMISH_MM = { chain: 25, spread: 229 } as const;
const DEFAULT_COHERENCY: Record<UnitsChoice, { chain: string; spread: string }> = {
  in: { chain: "1", spread: "9" },
  cm: { chain: "2.5", spread: "22.9" },
};

// req: unit.formation-fields
/** The Files "Add unit" resets to when a formation is chosen. */
export const NEW_UNIT_FILES: Readonly<Record<FormationType, string>> = {
  "close-order": "5",
  skirmish: "3",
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

// req: unit.add-dialog
// req: unit.formation-fields
/** The "Add unit" fields before anything is typed. */
export function unitFormDefaults(name: string, base: Base, units: UnitsChoice): UnitFormFields {
  return {
    name,
    base,
    shape: "rect",
    width: "25",
    depth: "25",
    diameter: "25",
    stands: "10",
    formation: "close-order",
    files: NEW_UNIT_FILES["close-order"],
    ...DEFAULT_COHERENCY[units],
  };
}

// req: unit.form-validation
export function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_NAME_LENGTH ? undefined : NAME_ERROR;
}

// req: unit.form-validation
export function sizeError(text: string): string | undefined {
  return wholeNumberIn(text, MAX_SIZE_MM) === undefined ? SIZE_ERROR : undefined;
}

// req: unit.form-validation
export function standsError(text: string): string | undefined {
  return wholeNumberIn(text, MAX_STANDS) === undefined ? STANDS_ERROR : undefined;
}

// req: unit.form-validation
/** Files must be from 1 to the stand count; unchecked while Stands is invalid. */
export function filesError(files: string, stands: string): string | undefined {
  const count = wholeNumberIn(stands, MAX_STANDS);
  return count === undefined ? undefined : filesErrorFor(files, { min: 1, max: count });
}

// req: unit.form-validation
// req: unit.files-range
function filesErrorFor(files: string, { min, max }: FilesRange): string | undefined {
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
function defaultFiles(stands: readonly Stand[]): string {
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
/** The form's field errors, and the unit it describes when there are none. */
export function readUnitForm(fields: UnitFormFields, units: UnitsChoice): UnitFormResult {
  const errors = withoutUndefined({
    name: nameError(fields.name),
    ...baseErrors(fields),
    stands: standsError(fields.stands),
    ...formationErrors(fields, units),
  });
  if (Object.keys(errors).length > 0) {
    return { errors, unit: null };
  }
  return {
    errors,
    unit: {
      name: fields.name.trim(),
      base: baseOf(fields),
      count: Number(fields.stands),
      formation: formationOf(fields, units),
      files: Number(fields.files),
    },
  };
}

// req: pack.add-unit
/** The "Add unit" form of a pack without formations: Name and Base make one skirmish stand. */
export function readStandForm(fields: UnitFormFields): UnitFormResult {
  const errors = withoutUndefined({ name: nameError(fields.name), ...baseErrors(fields) });
  if (Object.keys(errors).length > 0) {
    return { errors, unit: null };
  }
  return {
    errors,
    unit: {
      name: fields.name.trim(),
      base: baseOf(fields),
      count: 1,
      formation: { type: "skirmish", ...DEFAULT_SKIRMISH_MM },
      files: 1,
    },
  };
}

// req: unit.form-validation
function baseErrors(fields: UnitFormFields): UnitFormErrors {
  if (fields.base !== "custom") {
    return {};
  }
  if (fields.shape === "round") {
    return { diameter: sizeError(fields.diameter) };
  }
  return { width: sizeError(fields.width), depth: sizeError(fields.depth) };
}

// req: unit.form-validation
// req: unit.formation-fields
function formationErrors(fields: UnitFormFields, units: UnitsChoice): UnitFormErrors {
  const files = { files: filesError(fields.files, fields.stands) };
  return fields.formation === "close-order"
    ? files
    : { ...files, ...coherencyErrors(fields.chain, fields.spread, units) };
}

function baseOf(fields: UnitFormFields): Base {
  if (fields.base !== "custom") {
    return fields.base;
  }
  return fields.shape === "round"
    ? { shape: "round", diameter: Number(fields.diameter) }
    : { shape: fields.shape, width: Number(fields.width), depth: Number(fields.depth) };
}

// req: unit.formation-fields
function formationOf(fields: FormationFormFields, units: UnitsChoice): Formation {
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

// req: unit.group-dialog
// req: unit.mixed-bases
// req: unit.files-range
/** The "Group" fields for the stands: close order in the default Files, or skirmish if it can't. */
export function groupFormDefaults(
  name: string,
  stands: readonly Stand[],
  units: UnitsChoice,
): GroupFormFields {
  return {
    name,
    formation: closeOrderAllowed(stands) ? "close-order" : "skirmish",
    files: defaultFiles(stands),
    ...DEFAULT_COHERENCY[units],
  };
}

// req: unit.form-validation
// req: unit.mixed-bases
/** The "Group" form's field errors, and the new unit's name and formation when there are none. */
export function readGroupForm(
  fields: GroupFormFields,
  stands: readonly Stand[],
  units: UnitsChoice,
): GroupFormResult {
  const errors = withoutUndefined({
    name: nameError(fields.name),
    ...formationErrorsFor(fields, stands, units),
  });
  if (Object.keys(errors).length > 0) {
    return { errors, group: null };
  }
  return { errors, group: { name: fields.name.trim(), formation: formationOf(fields, units) } };
}

// req: unit.form-validation
// req: unit.mixed-bases
// req: unit.files-range
function formationErrorsFor(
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

// req: unit.group-dialog
// req: unit.group-order
/** The `unit.group` args making the stands, in the order given, into a new unit. */
export function unitGroupArgs(
  group: GroupSpec,
  standIds: readonly EntityId[],
  unitId: EntityId,
): UnitGroup["args"] {
  return {
    unit: { id: unitId, name: group.name, formation: group.formation, standIds: [...standIds] },
  };
}

// req: unit.rename-dialog
// req: unit.form-validation
/** The "Rename unit" form's error, and the trimmed name when there is none. */
export function readRenameForm(name: string): RenameFormResult {
  const error = nameError(name);
  return error === undefined
    ? { errors: {}, name: name.trim() }
    : { errors: { name: error }, name: null };
}

// req: unit.formation-dialog
// req: unit.reform-face
// req: unit.redress
// req: unit.mixed-bases
/**
 * The "Reform" fields for a unit: its formation, with the defaults for the other type, facing
 * Front, and "Redress the stands" ticked.
 */
export function reformFormDefaults(
  unit: Unit,
  stands: readonly Stand[],
  units: UnitsChoice,
): ReformFormFields {
  const { formation } = unit;
  const reform = { face: "front", redress: true } as const;
  if (formation.type === "skirmish") {
    return {
      formation: "skirmish",
      files: reformFilesDefaults(unit, stands).skirmish,
      chain: String(toTenths(formation.chain, units)),
      spread: String(toTenths(formation.spread, units)),
      ...reform,
    };
  }
  return {
    formation: "close-order",
    files: String(formation.files),
    ...DEFAULT_COHERENCY[units],
    ...reform,
  };
}

// req: unit.formation-dialog
// req: unit.redress
// req: unit.formation-fields
/**
 * The Files the "Reform" dialog resets to: a close-order unit's files for either formation; for
 * a skirmish unit, the close-order default, and 3 (at most its stand count) to redress in.
 */
export function reformFilesDefaults(
  unit: Unit,
  stands: readonly Stand[],
): Readonly<Record<FormationType, string>> {
  if (unit.formation.type === "close-order") {
    const files = String(unit.formation.files);
    return { "close-order": files, skirmish: files };
  }
  return {
    "close-order": defaultFiles(stands),
    skirmish: String(Math.min(REDRESS_FILES, stands.length)),
  };
}

// req: unit.redress
/** Whether "Redress the stands" shows: only for a skirmish unit with Skirmish chosen. */
export function redressShown(unit: Unit, fields: ReformFormFields): boolean {
  return unit.formation.type === "skirmish" && fields.formation === "skirmish";
}

// req: unit.formation-dialog
// req: unit.redress
/** Whether "Reform" lays the stands out staggered: into skirmish from close order, or redressing. */
export function reformStaggers(unit: Unit, fields: ReformFormFields): boolean {
  return (
    fields.formation === "skirmish" && (unit.formation.type === "close-order" || fields.redress)
  );
}

// req: unit.redress
/** Whether Face is held at "Front": skirmish without a stagger can't turn. */
export function faceLocked(unit: Unit, fields: ReformFormFields): boolean {
  return fields.formation === "skirmish" && !reformStaggers(unit, fields);
}

// req: unit.redress
/** The fields with `changes` made, Face forced to "Front" while it is locked. */
export function withReformChanges(
  unit: Unit,
  fields: ReformFormFields,
  changes: Partial<ReformFormFields>,
): ReformFormFields {
  const changed = { ...fields, ...changes };
  return faceLocked(unit, changed) ? { ...changed, face: "front" } : changed;
}

// req: unit.formation-dialog
// req: unit.reform-face
// req: unit.redress
// req: unit.form-validation
// req: unit.mixed-bases
/**
 * The "Reform" form's field errors, and the reform when there are none. While it staggers,
 * Skirmish's Files (1 to the stand count) is the `stagger`.
 */
export function readReformForm(
  unit: Unit,
  fields: ReformFormFields,
  stands: readonly Stand[],
  units: UnitsChoice,
): ReformFormResult {
  const staggers = reformStaggers(unit, fields);
  const errors = withoutUndefined({
    ...formationErrorsFor(fields, stands, units),
    ...(staggers ? { files: filesErrorFor(fields.files, { min: 1, max: stands.length }) } : {}),
  });
  if (Object.keys(errors).length > 0) {
    return { errors, reform: null };
  }
  const reform = { formation: formationOf(fields, units), face: fields.face };
  return { errors, reform: staggers ? { ...reform, stagger: Number(fields.files) } : reform };
}

// req: unit.formation-dialog
export function unitReformArgs(unitId: EntityId, reform: ReformSpec): UnitReform["args"] {
  return { unitId, ...reform };
}

/** The whole number from 1 to `max` that `text` holds, if it holds one. */
function wholeNumberIn(text: string, max: number): number | undefined {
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

function withoutUndefined(errors: UnitFormErrors): UnitFormErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as UnitFormErrors;
}

// req: unit.add-place
// req: unit.skirmish-layout
/** The stand centres of a new unit facing 0, with the layout's centre on `focus` in whole mm. */
export function newUnitLayout(unit: UnitSpec, focus: PlanePoint): Point[] {
  const centre = { x: roundMm(focus.x), y: roundMm(focus.y) };
  return unit.formation.type === "close-order"
    ? newCloseOrderLayout(unit, unit.files, centre)
    : staggeredLayout(
        Array.from({ length: unit.count }, () => ({ base: unit.base })),
        unit.files,
        unit.formation.chain,
        0,
        centre,
      );
}

// req: unit.add-place
// req: state.unit-centre
function newCloseOrderLayout(unit: UnitSpec, files: number, centre: PlanePoint): Point[] {
  const origin = { x: 0, y: 0 };
  const members: Stand[] = Array.from({ length: unit.count }, (_, i) => ({
    id: String(i),
    base: unit.base,
    position: origin,
    facing: 0,
  }));
  const offset = unitCentre(
    {
      id: "layout",
      name: unit.name,
      formation: unit.formation,
      standIds: members.map(({ id }) => id),
    },
    members,
  );
  const anchor = sub(centre, offset);
  return closeOrderLayout(
    { x: roundPosition(anchor.x), y: roundPosition(anchor.y) },
    0,
    members,
    files,
  );
}

// req: unit.add-place
/** The `unit.add` args for the unit with its stands at `positions`, all facing 0. */
export function unitAddArgs(
  unit: UnitSpec,
  positions: readonly Point[],
  newId: () => EntityId,
): UnitAdd["args"] {
  const unitId = newId();
  const stands = positions.map((position) => ({
    id: newId(),
    base: unit.base,
    position,
    facing: 0,
  }));
  return {
    unit: {
      id: unitId,
      name: unit.name,
      formation: unit.formation,
      standIds: stands.map(({ id }) => id),
    },
    stands,
  };
}
