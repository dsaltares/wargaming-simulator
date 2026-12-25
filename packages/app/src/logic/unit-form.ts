import type { UnitAdd } from "@wargaming/core/commands/unit-add.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { roundMm, roundPosition } from "@wargaming/core/model/clamp.ts";
import { closeOrderLayout, unitCentre } from "@wargaming/core/model/formation.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { staggeredLayout } from "@wargaming/core/model/stagger.ts";
import type { Formation } from "@wargaming/core/model/unit.ts";
import { sub } from "@wargaming/core/model/vector.ts";
import {
  DEFAULT_COHERENCY,
  type FormationType,
  formationErrors,
  formationOf,
  MAX_STANDS,
  nameError,
  STANDS_ERROR,
  type UnitFormErrors,
  type UnitFormFields,
  wholeNumberIn,
  withoutUndefined,
} from "./formation-form.ts";
import type { UnitsChoice } from "./units.ts";

/** A unit the form describes, in whole mm, with the Files it is laid out in. */
export type UnitSpec = {
  name: string;
  player: Seat;
  base: Base;
  count: number;
  formation: Formation;
  files: number;
};

export type UnitFormResult = { errors: UnitFormErrors; unit: UnitSpec | null };

export const SIZE_ERROR = "Enter a whole number from 1 to 300.";

const MAX_SIZE_MM = 300;

// req: unit.formation-fields
/** The Files "Add unit" resets to when a formation is chosen. */
export const NEW_UNIT_FILES: Readonly<Record<FormationType, string>> = {
  "close-order": "5",
  skirmish: "3",
};

// req: unit.add-dialog, player.add-field
// req: unit.formation-fields
/** The "Add unit" fields before anything is typed. */
export function unitFormDefaults(
  name: string,
  player: Seat,
  base: Base,
  units: UnitsChoice,
): UnitFormFields {
  return {
    name,
    player,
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
export function sizeError(text: string): string | undefined {
  return wholeNumberIn(text, MAX_SIZE_MM) === undefined ? SIZE_ERROR : undefined;
}

// req: unit.form-validation
export function standsError(text: string): string | undefined {
  return wholeNumberIn(text, MAX_STANDS) === undefined ? STANDS_ERROR : undefined;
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
      player: fields.player,
      base: baseOf(fields),
      count: Number(fields.stands),
      formation: formationOf(fields, units),
      files: Number(fields.files),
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

function baseOf(fields: UnitFormFields): Base {
  if (fields.base !== "custom") {
    return fields.base;
  }
  return fields.shape === "round"
    ? { shape: "round", diameter: Number(fields.diameter) }
    : { shape: fields.shape, width: Number(fields.width), depth: Number(fields.depth) };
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
        { files: unit.files, chain: unit.formation.chain, facing: 0, centre },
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

// req: unit.add-place, player.add-field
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
    unit: withPlayer(
      {
        id: unitId,
        name: unit.name,
        formation: unit.formation,
        standIds: stands.map(({ id }) => id),
      },
      unit.player,
    ),
    stands,
  };
}
