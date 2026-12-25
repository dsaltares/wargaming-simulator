import { z } from "zod";
import type { CommandResult } from "#/commands/command-result.ts";
import * as unitsRemove from "#/commands/units-remove.ts";
import { unitListError } from "#/commands/units-remove.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import { seatOfUnit } from "#/model/players.ts";
import type { Unit } from "#/model/unit.ts";
import { armyOf, type LostCamp, type OffTableStand, withArmy, withPlace } from "./army.ts";

// req: army.commands
export const ArmyTakeOffSchema = z.strictObject({
  type: z.literal("army.take-off"),
  args: z.strictObject({
    unitIds: z.array(EntityIdSchema),
    place: z.enum(["reserve", "aside", "lost"]),
  }),
});
export type ArmyTakeOff = z.infer<typeof ArmyTakeOffSchema>;
type TakeOffPlace = ArmyTakeOff["args"]["place"];

// req: army.take-off
/**
 * Removes the units; each stand with a troop goes to the end of its player's `offTable`, and with
 * `lost` each camp to the end of its player's `lostCamps`.
 */
export function apply(state: GameState, { unitIds, place }: ArmyTakeOff["args"]): CommandResult {
  const invalid = unitListError(state, unitIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const units = unitIds.flatMap((id) => state.units.filter((unit) => unit.id === id));
  const withStandsOff = units.reduce((next, unit) => withTakenOff(next, unit, place), state);
  return unitsRemove.apply(withStandsOff, { unitIds });
}

function withTakenOff(state: GameState, unit: Unit, place: TakeOffPlace): GameState {
  const stands = unit.standIds.flatMap((standId) =>
    state.stands.filter(({ id }) => id === standId),
  );
  const taken = stands.flatMap(({ id, troop }): OffTableStand[] =>
    troop === undefined ? [] : [{ id, place, troop }],
  );
  const lost = place === "lost" ? lostCampsAmong(stands) : [];
  if (taken.length === 0 && lost.length === 0) {
    return state;
  }
  const seat = seatOfUnit(unit);
  const army = armyOf(state, seat) ?? { seat, offTable: [] };
  const withStands = withArmy(state, {
    ...army,
    offTable: [...army.offTable, ...taken],
    lostCamps: [...(army.lostCamps ?? []), ...lost],
  });
  return withGarrisonsLost(withStands, new Set(lost.map(({ id }) => id)));
}

// req: army.lose-camp
function lostCampsAmong(stands: readonly Stand[]): LostCamp[] {
  return stands.flatMap(({ id, camp }) => (camp === undefined ? [] : [{ id, camp }]));
}

// req: army.lose-camp, army.garrison-follow
/** Marks lost the garrison of each camp, before the camp leaves the table, so it doesn't go back to reserve. */
function withGarrisonsLost(state: GameState, campIds: ReadonlySet<EntityId>): GameState {
  if (campIds.size === 0) {
    return state;
  }
  return (state.armies ?? []).reduce(
    (next, army) =>
      withArmy(next, {
        ...army,
        offTable: army.offTable.map((stand) =>
          stand.camp !== undefined && campIds.has(stand.camp) ? withPlace(stand, "lost") : stand,
        ),
      }),
    state,
  );
}
