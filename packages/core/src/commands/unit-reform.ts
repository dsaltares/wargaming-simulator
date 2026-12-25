import { z } from "zod";
import { closeOrderLayoutAbout, unitCentre, unitFacing, unitStands } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { FACE_TURNS, FaceSchema, FormationSchema, type Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { changeFormation, staggered } from "./formation-change.ts";
import { formationError } from "./unit-checks.ts";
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
  return changeFormation(state, {
    unitId: args.unitId,
    formation: args.formation,
    invalid: () => argsError(args),
    layOut: (unit) => reformedStands(state, unit, args),
  });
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
  return staggered(members, {
    files: stagger,
    chain: formation.chain,
    facing,
    centre,
  });
}
