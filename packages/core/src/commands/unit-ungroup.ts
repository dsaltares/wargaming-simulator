import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { type Formation, type Unit, UnitNameSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { firstDefined, nameError, repeatedId } from "./unit-checks.ts";

// req: state.unit-commands
/** Ungroup a unit: the ID and name of the one-stand unit each of its stands becomes. */
export const UnitUngroupSchema = z.strictObject({
  type: z.literal("unit.ungroup"),
  args: z.strictObject({
    unitId: EntityIdSchema,
    units: z.array(z.strictObject({ id: EntityIdSchema, name: UnitNameSchema })),
  }),
});
export type UnitUngroup = z.infer<typeof UnitUngroupSchema>;

// req: state.ungroup
// req: token.ungroup
/** Replaces the unit, in place, with one-stand units keeping its tokens; no stand moves. */
export function apply(state: GameState, args: UnitUngroup["args"]): CommandResult {
  const unit = state.units.find(({ id }) => id === args.unitId);
  if (unit === undefined) {
    return commandError("unit-not-found", `No unit with ID ${args.unitId}`);
  }
  if (args.units.length !== unit.standIds.length) {
    return commandError("invalid-unit-list", "Give one new unit for each of the unit's stands");
  }
  const invalid =
    repeatedId(
      state,
      args.units.map(({ id }) => id),
    ) ?? firstDefined(args.units, ({ name }) => nameError(name));
  if (invalid !== undefined) {
    return invalid;
  }
  const formation = singleStandFormation(unit.formation);
  const singles = unit.standIds.flatMap((standId, i): Unit[] => {
    const single = args.units[i];
    return single === undefined
      ? []
      : [{ ...unit, id: single.id, name: single.name, formation, standIds: [standId] }];
  });
  return {
    ok: true,
    state: {
      ...state,
      units: state.units.flatMap((other) => (other === unit ? singles : [other])),
    },
  };
}

// req: state.ungroup
function singleStandFormation(formation: Formation): Formation {
  return formation.type === "close-order" ? { type: "close-order", files: 1 } : formation;
}
