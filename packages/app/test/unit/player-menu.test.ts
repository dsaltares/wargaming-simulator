import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import { standAt, tableWith, unitId } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { coversOnePlayer, handOverCommand, markedSeat } from "#/logic/player-menu.ts";
import type { Selection } from "#/logic/selection.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const U = unitId(0);
const V = unitId(1);

/** Units `U` (stand `A`) and `V` (stand `B`); `V` is the second player's when `split`. */
function twoUnits(split: boolean): GameState {
  const game = tableWith(standAt("A", SQUARE_25, 0), standAt("B", SQUARE_25, -200));
  return {
    ...game,
    units: game.units.map((unit) => (split && unit.id === V ? withPlayer(unit, 2) : unit)),
  };
}

const units = (...ids: string[]): Selection => ({ kind: "units", ids });
const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

describe("the Player submenu's logic", () => {
  it("[player.menu#give] gives the selected units in selection order, and nothing to their own player", () => {
    const game = twoUnits(false);
    expect(markedSeat(units(V, U), game)).toBe(1);
    expect(handOverCommand(units(V, U), game, 2)).toEqual({
      type: "units.set-player",
      args: { unitIds: [V, U], player: 2 },
    });
    expect(handOverCommand(units(V, U), game, 1)).toBeNull();
  });

  it("[player.menu#mixed] marks no player for units of both", () => {
    const game = twoUnits(true);
    expect(markedSeat(units(U, V), game)).toBeNull();
    expect(handOverCommand(units(U, V), game, 1)?.args).toEqual({ unitIds: [U, V], player: 1 });
  });

  it("[player.menu#disabled] selected stands are no units to hand over", () => {
    const game = twoUnits(false);
    expect(markedSeat(stands("A"), game)).toBeNull();
    expect(handOverCommand(stands("A"), game, 2)).toBeNull();
  });

  it("[unit.group-dialog#players] the covered stands are of one player only when their units are", () => {
    expect(coversOnePlayer(units(U, V), twoUnits(false))).toBe(true);
    expect(coversOnePlayer(units(U, V), twoUnits(true))).toBe(false);
    expect(coversOnePlayer(stands("A", "B"), twoUnits(true))).toBe(false);
    expect(coversOnePlayer(stands("B"), twoUnits(true))).toBe(true);
  });
});
