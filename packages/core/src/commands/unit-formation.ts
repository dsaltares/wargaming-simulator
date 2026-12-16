import { z } from "zod";
import { unitCentre, unitFacing, unitStands } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { staggeredLayout } from "#/model/stagger.ts";
import { FormationSchema, type Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit, formationError } from "./unit-checks.ts";

// req: state.unit-commands
// req: state.stagger-arg
/** Change a unit's formation; into skirmish, `stagger` files lay the stands out staggered. */
export const UnitFormationSchema = z.strictObject({
  type: z.literal("unit.formation"),
  args: z.strictObject({
    unitId: EntityIdSchema,
    formation: FormationSchema,
    stagger: z.int().min(1).max(100).optional(),
  }),
});
export type UnitFormation = z.infer<typeof UnitFormationSchema>;
type Args = UnitFormation["args"];

// req: state.set-formation
// req: state.placement
/**
 * Sets the unit's formation. Into skirmish no stand moves unless `stagger` is given; into close
 * order the first stand stays put and the rest are laid out from it. A unit whose stands move is
 * placed where it overlaps nothing.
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
  if (reformed.formation.type === "skirmish" && args.stagger === undefined) {
    return { ok: true, state: next };
  }
  const placed = placeNewUnit(next, reformed, movedStands(state, unit, args));
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the unit");
  }
  return { ok: true, state: withStandsReplaced(next, placed) };
}

// req: state.set-formation
function argsError(args: Args): CommandResult | undefined {
  const formation = formationError(args.formation);
  return formation === undefined && args.stagger !== undefined && args.formation.type !== "skirmish"
    ? commandError("invalid-formation", "Only a skirmish formation can be staggered")
    : formation;
}

// req: state.set-formation
// req: state.stagger
/** The unit's stands, staggered at its old centre and facing when `stagger` is given. */
function movedStands(state: GameState, unit: Unit, args: Args): Stand[] {
  const members = unitStands(unit, state.stands);
  if (args.formation.type !== "skirmish" || args.stagger === undefined) {
    return members;
  }
  const facing = unitFacing(unit, state.stands);
  const positions = staggeredLayout(
    members,
    args.stagger,
    args.formation.chain,
    facing,
    unitCentre(unit, state.stands),
  );
  return members.map((stand, i) => ({
    ...stand,
    facing,
    position: positions[i] ?? stand.position,
  }));
}
