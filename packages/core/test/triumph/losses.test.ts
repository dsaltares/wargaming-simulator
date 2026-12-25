import { describe, expect, it } from "vitest";
import { type GameState, GameStateSchema, type Stand } from "#/model/game-state.ts";
import type { OffTableStand } from "#/triumph/army.ts";
import { LOST_CAMP_HALF_POINTS, lostHalfPoints, VICTORY_LOST_POINTS } from "#/triumph/losses.ts";
import { newGame, standAt, unitOf } from "#test/fixtures.ts";

const id = (letter: string) => letter.repeat(21);

function offTable(
  letter: string,
  place: "reserve" | "aside" | "lost",
  troop: OffTableStand["troop"],
) {
  return { id: id(letter), place, troop } as const;
}

/** "Player 1" has lost a Fortified Camp, a Spear and Knights worth 3.5, and has a stand in each other place. */
function withLosses(): GameState {
  const camp: Stand = {
    ...standAt(id("C"), { shape: "rect", width: 80, depth: 40 }, 0, 200),
    camp: "camp",
  };
  return {
    ...newGame(),
    stands: [camp],
    units: [unitOf(id("U"), [camp.id], undefined, "Camp")],
    armies: [
      {
        seat: 1,
        offTable: [
          offTable("A", "lost", { type: "spear" }),
          offTable("B", "lost", { type: "knights", halfPoints: 7 }),
          offTable("D", "reserve", { type: "archers" }),
          offTable("E", "aside", { type: "skirmishers" }),
          { id: id("G"), place: "garrison", camp: camp.id, troop: { type: "horde" } },
        ],
        lostCamps: [{ id: id("F"), camp: "fortified-camp" }],
      },
    ],
    game: "triumph",
  };
}

describe("the points a player has lost", () => {
  it("[army.lost-points#sum] counts lost stands and 8 for a lost camp, nothing else", () => {
    const game = withLosses();
    expect(GameStateSchema.safeParse(game).success).toBe(true);

    expect(lostHalfPoints(game, 1) / 2).toBe(15.5);
    expect(lostHalfPoints(game, 2)).toBe(0);
  });

  it("[army.lost-points#sum] a lost camp is worth 8 points whatever its kind, out of 16", () => {
    expect(LOST_CAMP_HALF_POINTS / 2).toBe(8);
    expect(VICTORY_LOST_POINTS).toBe(16);
  });
});
