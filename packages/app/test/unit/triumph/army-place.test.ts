import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { okState, standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { reserveOf, withArmy } from "@wargaming/core/triumph/army.ts";
import type { ArmyPlace } from "@wargaming/core/triumph/army-place.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { armyParts } from "#/logic/triumph/army-panel.ts";
import { armyPlaceArgs, type Placing, troopAs } from "#/logic/triumph/army-place.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import {
  counter,
  importSample,
  newTriumphGame,
  sampleList,
} from "#test/fixtures/triumph-sample.ts";

const FOCUS = { x: 0, y: 0 };

function imported(seat: Seat = 1): GameState {
  const command = seat === 1 ? importSample() : armyImportCommand(2, sampleList(), counter("T"));
  return okState(applyCommand(newTriumphGame(), command));
}

function atStep(game: GameState, step: Battle["step"]): GameState {
  return { ...game, battle: { advantage: "b", flankMarches: [], lateCamps: [], step } };
}

/** The first stands of each reserve row of the player, as many as `counts` gives its name, in the panel's order. */
function chosen(game: GameState, seat: Seat, picks: readonly [string, number][]): EntityId[] {
  const counts = new Map(picks);
  const part = armyParts(game).find((each) => each.seat === seat);
  const reserve = part?.kind === "army" ? part.sections[0] : undefined;
  return (reserve?.rows ?? []).flatMap((row) => row.standIds.slice(0, counts.get(row.name) ?? 0));
}

/** The choice of `army.choose#count`: the general, both Chariots and both Raiders. */
const FIVE: [string, number][] = [
  ["Chariots, general", 1],
  ["Chariots", 2],
  ["Raiders", 2],
];

function placed(game: GameState, placing: Placing): ArmyPlace["args"] {
  const args = armyPlaceArgs(game, placing, FOCUS, counter("U"));
  if (args === "no-room") {
    throw new Error("no room");
  }
  return args;
}

const layout = ({ units }: ArmyPlace["args"]) =>
  units.flatMap(({ unit, stands }) =>
    stands.map(({ position, facing }) => [unit.name, position.x, position.y, facing]),
  );

/** A Triumph! game whose "Player 1" has these troops in reserve, with the IDs R0, R1… */
function withReserve(game: GameState, troops: readonly Troop[]): GameState {
  const offTable = troops.map((troop, index) => ({
    id: `R${String(index).padStart(20, "0")}`,
    place: "reserve" as const,
    troop,
  }));
  return withArmy(game, { seat: 1, offTable });
}

describe("placing stands from the reserve", () => {
  it("[army.place-button#row] lines up the five in Player 1's zone, facing Player 2, keeping IDs and troops", () => {
    const game = atStep(imported(), "centre");
    const standIds = chosen(game, 1, FIVE);
    const args = placed(game, { seat: 1, standIds });

    expect(layout(args)).toEqual([
      ["Chariots", 80, 180, 1800],
      ["Chariots 2", 40, 180, 1800],
      ["Chariots 3", 0, 180, 1800],
      ["Raiders", -40, 170, 1800],
      ["Raiders 2", -80, 170, 1800],
    ]);
    const reserve = new Map(reserveOf(game, 1).map(({ id, troop }) => [id, troop]));
    expect(args.units.flatMap(({ stands }) => stands.map(({ id }) => id))).toEqual(standIds);
    expect(args.units.map(({ stands }) => stands[0]?.troop)).toEqual(
      standIds.map((id) => reserve.get(id)),
    );
    expect(args.units[0]?.stands[0]?.troop?.general).toBe(true);
    expect(args.units.map(({ unit }) => [unit.player ?? 1, unit.standIds])).toEqual(
      standIds.map((id) => [1, [id]]),
    );

    const after = okState(applyCommand(game, { type: "army.place", args }));
    expect(reserveOf(after, 1)).toHaveLength(7);
  });

  it("[army.place-button#row] Player 2's row lands at their own edge, fronts in line, facing Player 1", () => {
    const game = atStep(imported(2), "centre");
    const args = placed(game, { seat: 2, standIds: chosen(game, 2, FIVE) });

    expect(layout(args)).toEqual([
      ["Chariots", -80, -180, 0],
      ["Chariots 2", -40, -180, 0],
      ["Chariots 3", 0, -180, 0],
      ["Raiders", 40, -170, 0],
      ["Raiders 2", 80, -170, 0],
    ]);
    expect(args.units.map(({ unit }) => unit.player)).toEqual([2, 2, 2, 2, 2]);
  });

  it("[army.place-where#flank] after the deployment the row is centred on the focus, fronts in line, facing 0", () => {
    const game = atStep(imported(), "done");
    const args = placed(game, { seat: 1, standIds: chosen(game, 1, FIVE) });

    expect(layout(args)).toEqual([
      ["Chariots", -80, 0, 0],
      ["Chariots 2", -40, 0, 0],
      ["Chariots 3", 0, 0, 0],
      ["Raiders", 40, 10, 0],
      ["Raiders 2", 80, 10, 0],
    ]);
  });

  it("[army.place-where#flank] the row is centred on the camera's focus, rounded to whole mm, and moves aside", () => {
    const game = imported();
    const standIds = chosen(game, 1, [
      ["Chariots, general", 1],
      ["Rabble", 1],
    ]);
    const args = armyPlaceArgs(game, { seat: 1, standIds }, { x: 100.4, y: -50.6 }, counter("U"));

    expect(args !== "no-room" && layout(args)).toEqual([
      ["Chariots", 80, -51, 0],
      ["Rabble", 120, -46, 0],
    ]);

    const blocker = standAt("B".repeat(21), { shape: "rect", width: 40, depth: 40 }, 100, -51);
    const taken = { ...game, stands: [blocker], units: [unitOf("U".repeat(21), [blocker.id])] };
    const aside = armyPlaceArgs(taken, { seat: 1, standIds }, { x: 100, y: -51 }, counter("U"));
    expect(aside !== "no-room" && layout(aside).map(([, x, y]) => [x, y])).not.toContainEqual([
      80, -51,
    ]);
  });

  it("[army.place-where#full] gives no-room when the only stand on the table covers it", () => {
    const blocker = standAt("B".repeat(21), { shape: "rect", width: 960, depth: 640 }, 0);
    const game = withReserve(
      {
        ...newTriumphGame(),
        stands: [blocker],
        units: [unitOf("U".repeat(21), [blocker.id])],
      },
      [{ type: "spear" }],
    );
    const standIds = reserveOf(game, 1).map(({ id }) => id);

    expect(armyPlaceArgs(game, { seat: 1, standIds }, FOCUS, counter("U"))).toBe("no-room");
  });

  it("[army.place-where#full] 24 stands fill a row of the table, and 25 don't fit", () => {
    const game = newTriumphGame();
    const spears = (count: number) =>
      Array.from({ length: count }, () => ({ type: "spear" as const }));
    const place = (count: number) => {
      const full = withReserve(game, spears(count));
      const standIds = reserveOf(full, 1).map(({ id }) => id);
      return armyPlaceArgs(full, { seat: 1, standIds }, FOCUS, counter("U"));
    };

    expect(game.table.width).toBe(24 * 40);
    const row = place(24);
    expect(row !== "no-room" && row.units).toHaveLength(24);
    expect(place(25)).toBe("no-room");
  });

  it("[army.place-as#dismount] places the Rabble and a Knights as Heavy Foot, keeping the greater worth", () => {
    const game = imported();
    const standIds = chosen(game, 1, [
      ["Knights", 1],
      ["Rabble", 1],
    ]);
    const args = placed(game, { seat: 1, standIds, type: "heavy-foot" });

    expect(args.units.map(({ unit }) => unit.name)).toEqual(["Heavy Foot", "Heavy Foot 2"]);
    expect(args.units.map(({ stands }) => [stands[0]?.base, stands[0]?.troop])).toEqual([
      [
        { shape: "rect", width: 40, depth: 15 },
        { type: "heavy-foot", note: "Hill and marsh dwellers" },
      ],
      [
        { shape: "rect", width: 40, depth: 15 },
        { type: "heavy-foot", halfPoints: 7, battleLine: "half", note: "Noble knights" },
      ],
    ]);
  });

  it("[army.place-as#dismount] a stand worth less than the new type is worth its cost, and the general stays", () => {
    expect(troopAs({ type: "rabble", general: true }, "knights")).toEqual({
      type: "knights",
      general: true,
    });
    expect(troopAs({ type: "knights" }, "rabble")).toEqual({ type: "rabble", halfPoints: 8 });
    expect(troopAs({ type: "knights", halfPoints: 7 }, "spear")).toEqual({ type: "spear" });
    expect(troopAs({ type: "knights", halfPoints: 7 }, "warriors")).toEqual({
      type: "warriors",
      halfPoints: 7,
    });
  });
});
