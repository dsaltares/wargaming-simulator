import { describe, expect, it } from "vitest";
import { type GameState, GameStateSchema, type Stand } from "#/model/game-state.ts";
import type { Army, OffTableStand } from "#/triumph/army.ts";
import {
  LOST_CAMP_HALF_POINTS,
  lostHalfPoints,
  VICTORY_LOST_POINTS,
  victorSeat,
} from "#/triumph/losses.ts";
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

/** A lost camp for each 8 points and a stand worth the rest. */
function lostArmy(seat: 1 | 2, points: number): Army {
  const camps = Math.floor(points / 8);
  const rest = (points - camps * 8) * 2;
  return {
    seat,
    offTable:
      rest === 0
        ? []
        : [
            {
              id: `L${seat}S`.padEnd(21, "0"),
              place: "lost",
              troop: { type: "horde", halfPoints: rest },
            },
          ],
    lostCamps: Array.from({ length: camps }, (_, index) => ({
      id: `L${seat}C${index}`.padEnd(21, "0"),
      camp: "camp" as const,
    })),
  };
}

function annAndBoLost(ann: number, bo: number): GameState {
  return {
    ...newGame(),
    players: [
      { seat: 1, name: "Ann", colour: "red" },
      { seat: 2, name: "Bo", colour: "blue" },
    ],
    armies: [lostArmy(1, ann), lostArmy(2, bo)],
    game: "triumph",
  };
}

describe("the victory condition", () => {
  it("[army.victory#who] is met by nobody, Ann, Ann, nobody, Bo and Ann", () => {
    const losses = [
      [0, 15.5],
      [0, 16],
      [12, 16],
      [16, 16],
      [20, 16],
      [20, 20.5],
    ] as const;

    const victors = losses.map(([ann, bo]) => {
      const game = annAndBoLost(ann, bo);
      expect(lostHalfPoints(game, 1) / 2).toBe(ann);
      expect(lostHalfPoints(game, 2) / 2).toBe(bo);
      return victorSeat(game);
    });

    expect(victors).toEqual([null, 1, 1, null, 2, 1]);
  });

  it("[army.victory#who] is met by nobody in a game without two players", () => {
    const { players: _, ...game } = annAndBoLost(0, 16);
    const one = { ...game, players: [{ seat: 1, name: "Ann", colour: "red" }] } as GameState;

    expect(victorSeat(one)).toBeNull();
  });
});
