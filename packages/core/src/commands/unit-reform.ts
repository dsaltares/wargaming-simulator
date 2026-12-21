import { z } from "zod";
import { closeOrderLayoutAbout, unitCentre, unitFacing, unitStands } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { staggeredLayout } from "#/model/stagger.ts";
import { FACE_TURNS, FaceSchema, FormationSchema, type Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit, formationError } from "./unit-checks.ts";
import { UnitFormationSchema } from "./unit-formation.ts";

// req: state.unit-commands
// req: state.reform
/** Reform a unit about its centre: a new formation, turned to `face`. */
export const UnitReformSchema = z.strictObject({
  type: z.literal("unit.reform"),
  args: z.strictObject({
    unitId: EntityIdSchema,
    formation: FormationSchema,
    face: FaceSchema,
    stagger: UnitFormationSchema.shape.args.shape.stagger,
  }),
});
export type UnitReform = z.infer<typeof UnitReformSchema>;
type Args = UnitReform["args"];

// req: state.reform
// req: state.reform-skirmish
// req: state.reform-errors
// req: state.placement
/**
 * Sets the unit's formation and lays its stands out again about its old centre, turned to
 * `face`. Into skirmish without `stagger` no stand moves.
 */
export function apply(state: GameState, args: Args): CommandResult {
  const unit = state.units.find(({ id }) => id === args.unitId);
  if (unit === undefined) {
    return commandError("unit-not-found", `No unit with ID ${args.unitId}`);
  }
  const reformed = { ...unit, formation: args.formation };
  const invalid = argsError(args) ?? baseMisfit(state, reformed);
  if (invalid !== undefined) {
    return invalid;
  }
  const next = {
    ...state,
    units: state.units.map((other) => (other === unit ? reformed : other)),
  };
  const stands = reformedStands(state, unit, args);
  if (stands === undefined) {
    return { ok: true, state: next };
  }
  const placed = placeNewUnit(next, reformed, stands);
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the unit");
  }
  return { ok: true, state: withStandsReplaced(next, placed) };
}

// req: state.reform-errors
function argsError(args: Args): CommandResult | undefined {
  const formation = formationError(args.formation);
  if (formation !== undefined) {
    return formation;
  }
  if (args.stagger !== undefined && args.formation.type !== "skirmish") {
    return commandError("invalid-formation", "Only a skirmish formation can be staggered");
  }
  return args.formation.type === "skirmish" && args.stagger === undefined && args.face !== "front"
    ? commandError("invalid-formation", "A skirmish unit turns only when it is staggered")
    : undefined;
}

// req: state.reform
// req: state.reform-skirmish
/**
 * The unit's stands laid out about its centre before the reform, at the turned facing;
 * `undefined` into skirmish without `stagger`, where no stand moves.
 */
function reformedStands(state: GameState, unit: Unit, args: Args): Stand[] | undefined {
  const { formation, stagger } = args;
  const members = unitStands(unit, state.stands);
  const centre = unitCentre(unit, state.stands);
  const facing = (unitFacing(unit, state.stands) + FACE_TURNS[args.face]) % 3600;
  if (formation.type === "close-order") {
    return closeOrderLayoutAbout(centre, facing, members, formation.files);
  }
  if (stagger === undefined) {
    return undefined;
  }
  const positions = staggeredLayout(members, stagger, formation.chain, facing, centre);
  return members.map((stand, i) => ({
    ...stand,
    facing,
    position: positions[i] ?? stand.position,
  }));
}
