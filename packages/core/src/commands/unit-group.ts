import { z } from "zod";
import { unitStands } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { withStandsLeavingUnits } from "#/model/leave-units.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { seatOfUnit, withPlayer } from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import { sumTokens } from "#/model/tokens.ts";
import { type Unit, UnitSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit, formationError, leavingMisfit, nameError, repeatedId } from "./unit-checks.ts";

// req: state.unit-commands
// req: token.group
// req: player.group
/** Group stands into a new unit: the whole unit but its tokens, naming stands in the game. */
export const UnitGroupSchema = z.strictObject({
  type: z.literal("unit.group"),
  args: z.strictObject({ unit: UnitSchema.omit({ tokens: true, player: true }) }),
});
export type UnitGroup = z.infer<typeof UnitGroupSchema>;

// req: state.group
// req: state.placement
/**
 * Takes the unit's stands out of their units, appends the unit, lays it out if close order and
 * places it where it overlaps nothing.
 */
export function apply(state: GameState, args: UnitGroup["args"]): CommandResult {
  const invalid = invalidGroup(state, args.unit);
  if (invalid !== undefined) {
    return invalid;
  }
  const [seat = 1] = sourceSeats(state, args.unit.standIds);
  const unit = withPlayer(withAbsorbedTokens(state, args.unit), seat);
  const left = withStandsLeavingUnits(state, new Set(unit.standIds));
  const grouped = { ...left, units: [...left.units, unit] };
  const placed = placeNewUnit(grouped, unit, unitStands(unit, grouped.stands));
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the new unit");
  }
  return { ok: true, state: withStandsReplaced(grouped, placed) };
}

// req: token.group
/** The unit with the summed tokens of every unit all of whose stands it takes. */
function withAbsorbedTokens(state: GameState, unit: Unit): Unit {
  const taken = new Set(unit.standIds);
  const absorbed = state.units.filter(({ standIds }) => standIds.every((id) => taken.has(id)));
  const tokens = sumTokens(absorbed);
  return tokens.length > 0 ? { ...unit, tokens } : unit;
}

// req: player.group
/** The seats of the units the stands come from. */
function sourceSeats(state: GameState, standIds: readonly string[]): Set<Seat> {
  const taken = new Set(standIds);
  const sources = state.units.filter((unit) => unit.standIds.some((id) => taken.has(id)));
  return new Set(sources.map(seatOfUnit));
}

// req: player.group
function mixedPlayers(state: GameState, standIds: readonly string[]): CommandResult | undefined {
  return sourceSeats(state, standIds).size > 1
    ? commandError("mixed-players", "The stands come from units of different players")
    : undefined;
}

// req: state.group-errors
function invalidGroup(state: GameState, unit: Unit): CommandResult | undefined {
  const { standIds } = unit;
  if (standIds.length === 0 || new Set(standIds).size !== standIds.length) {
    return commandError("invalid-stand-list", "List each stand to group once, and at least one");
  }
  const missing = standIds.find((id) => !state.stands.some((stand) => stand.id === id));
  if (missing !== undefined) {
    return commandError("stand-not-found", `No stand with ID ${missing}`);
  }
  return (
    repeatedId(state, [unit.id]) ??
    nameError(unit.name) ??
    formationError(unit.formation) ??
    baseMisfit(state, unit) ??
    leavingMisfit(state, new Set(standIds)) ??
    mixedPlayers(state, standIds)
  );
}
