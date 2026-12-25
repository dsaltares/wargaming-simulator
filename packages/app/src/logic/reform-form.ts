import type { UnitReform } from "@wargaming/core/commands/unit-reform.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Face, Formation, Unit } from "@wargaming/core/model/unit.ts";
import {
  DEFAULT_COHERENCY,
  defaultFiles,
  type FormationFormFields,
  type FormationType,
  filesErrorFor,
  formationErrorsFor,
  formationOf,
  type UnitFormErrors,
  withoutUndefined,
} from "./formation-form.ts";
import { toTenths, type UnitsChoice } from "./units.ts";

/** The Reform fields as typed: the Formation fields, Face and "Redress the stands". */
export type ReformFormFields = FormationFormFields & { face: Face; redress: boolean };

/** A reform: the new formation, the face to turn to, and the Files to stagger the stands in. */
export type ReformSpec = { formation: Formation; face: Face; stagger?: number };

export type ReformFormResult = { errors: UnitFormErrors; reform: ReformSpec | null };

const REDRESS_FILES = 3;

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
