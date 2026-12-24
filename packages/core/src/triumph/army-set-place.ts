import { z } from "zod";
import { type CommandResult, commandError } from "#/commands/command-result.ts";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import {
  campSeatOf,
  garrisonOf,
  OffTablePlaceSchema,
  offTableStandOf,
  withArmy,
  withGarrisonToken,
  withPlace,
} from "./army.ts";
import { offTableListError, withoutGarrisonTokens } from "./army-discard.ts";

// req: army.commands
export const ArmySetPlaceSchema = z.strictObject({
  type: z.literal("army.set-place"),
  args: z
    .strictObject({
      standIds: z.array(EntityIdSchema),
      place: OffTablePlaceSchema,
      camp: EntityIdSchema.optional(),
    })
    .refine(({ place, camp }) => (place === "garrison") === (camp !== undefined), {
      path: ["camp"],
      message: "A garrison, and only a garrison, has a camp",
    }),
});
export type ArmySetPlace = z.infer<typeof ArmySetPlaceSchema>;
type SetPlaceArgs = ArmySetPlace["args"];

// req: army.set-place
/** Gives the off-table stands the place, keeping their order; the camp's unit gets or loses `garrisoned`. */
export function apply(state: GameState, args: SetPlaceArgs): CommandResult {
  const invalid = offTableListError(state, args.standIds) ?? garrisonError(state, args);
  if (invalid !== undefined) {
    return invalid;
  }
  const { standIds, place, camp } = args;
  const listed = new Set(standIds);
  const untokened = withoutGarrisonTokens(state, standIds);
  const moved = (state.armies ?? []).reduce(
    (next, army) =>
      withArmy(next, {
        ...army,
        offTable: army.offTable.map((stand) =>
          listed.has(stand.id) ? withPlace(stand, place, camp) : stand,
        ),
      }),
    untokened,
  );
  return { ok: true, state: camp === undefined ? moved : withGarrisonToken(moved, camp, 1) };
}

function garrisonError(state: GameState, { standIds, camp }: SetPlaceArgs) {
  if (camp === undefined) {
    return undefined;
  }
  const [standId, ...others] = standIds;
  if (standId === undefined || others.length > 0) {
    return commandError("invalid-stand-list", "A camp has one garrison");
  }
  return campError(state, standId, camp);
}

function campError(state: GameState, standId: EntityId, camp: EntityId) {
  const seat = offTableStandOf(state, standId)?.seat;
  if (seat === undefined || campSeatOf(state, camp) !== seat) {
    return commandError("camp-not-found", `The stand's player has no camp ${camp}`);
  }
  const garrison = garrisonOf(state, camp);
  return garrison !== undefined && garrison.id !== standId
    ? commandError("camp-garrisoned", `Stand ${garrison.id} garrisons camp ${camp}`)
    : undefined;
}
