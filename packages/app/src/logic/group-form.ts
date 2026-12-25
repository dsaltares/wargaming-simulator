import type { UnitGroup } from "@wargaming/core/commands/unit-group.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Formation } from "@wargaming/core/model/unit.ts";
import {
  closeOrderAllowed,
  DEFAULT_COHERENCY,
  defaultFiles,
  type FormationFormFields,
  formationErrorsFor,
  formationOf,
  nameError,
  type UnitFormErrors,
  withoutUndefined,
} from "./formation-form.ts";
import type { UnitsChoice } from "./units.ts";

/** The Name and Formation fields, as typed: all a form over existing stands has. */
export type GroupFormFields = FormationFormFields & { name: string };

/** A new unit made of stands already in the game. */
export type GroupSpec = { name: string; formation: Formation };

export type GroupFormResult = { errors: UnitFormErrors; group: GroupSpec | null };

export type RenameFormResult = { errors: UnitFormErrors; name: string | null };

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
