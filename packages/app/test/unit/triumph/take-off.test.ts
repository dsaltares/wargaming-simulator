import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { okState, standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { armyOf, reserveOf } from "@wargaming/core/triumph/army.ts";
import type { BattleStep } from "@wargaming/core/triumph/battle.ts";
import { describe, expect, it } from "vitest";
import { removeCommand, removeSelected } from "#/logic/delete-selected.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { readBuilderList } from "#/logic/triumph/builder-list.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import { takeOffCommand, takeOffPlaces } from "#/logic/triumph/take-off.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

const BASE = { shape: "rect", width: 40, depth: 15 } as const;
const GENERAL_UNIT = "Ugeneral0000000000000";
const SPEAR_UNIT = "Uspear000000000000000";
const CAMP_UNIT = "Ucamp0000000000000000";
const SPEAR_1_UNIT = "Uspear100000000000000";
const KNIGHTS_UNIT = "Uknights0000000000000";

function idMaker(prefix: string): () => string {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

function apply(state: GameState, command: Command): GameState {
  return okState(applyCommand(state, command));
}

function triumphAt(step: BattleStep): GameState {
  const newId = idMaker("id");
  return {
    ...newGameFor(PACKS.triumph, newId),
    players: [
      { seat: 1, name: "Player 1", colour: "red" },
      { seat: 2, name: "Player 2", colour: "blue" },
    ],
    battle: { advantage: "b", flankMarches: [], lateCamps: [], step },
  };
}

function imported(state: GameState): GameState {
  const read = readBuilderList(SAMPLE);
  if (!read.ok) {
    throw new Error(`the sample list reads as ${read.error}`);
  }
  return apply(state, armyImportCommand(1, read.list, idMaker("R")));
}

function withGeneralPlaced(state: GameState): GameState {
  const general = reserveOf(state, 1).find(({ troop }) => troop.general === true);
  if (general === undefined) {
    throw new Error("the sample list has no general");
  }
  const stand: Stand = { ...standAt(general.id, BASE, 0, 300, 1800), troop: general.troop };
  const unit = unitOf(GENERAL_UNIT, [stand.id], undefined, "General");
  return apply(state, { type: "army.place", args: { units: [{ unit, stands: [stand] }] } });
}

function withUnit(state: GameState, id: string, stand: Stand, seat: Seat): GameState {
  const unit = { ...unitOf(id, [stand.id], undefined, "Unit"), player: seat };
  return apply(state, { type: "unit.add", args: { unit, stands: [stand] } });
}

function withSpear(state: GameState): GameState {
  const stand = { ...standAt("Sspear000000000000000", BASE, 0, -300), troop: { type: "spear" } };
  return withUnit(state, SPEAR_UNIT, stand as Stand, 2);
}

function withCamp(state: GameState): GameState {
  const camp: Stand = {
    ...standAt("Scamp0000000000000000", { shape: "rect", width: 80, depth: 40 }, 300, 300),
    camp: "camp",
  };
  return withUnit(state, CAMP_UNIT, camp, 1);
}

/** "Player 1" imported the sample list and placed the general; "Player 2" has one "Spear" added by hand. */
function deploying(step: BattleStep): GameState {
  return withCamp(withSpear(withGeneralPlaced(imported(triumphAt(step)))));
}

const units = (...ids: string[]) => ({ kind: "units", ids }) as const;

function deleted(state: GameState, ...ids: string[]): { command: Command; after: GameState } {
  const command = removeSelected(units(...ids), state) ?? expect.unreachable();
  return { command, after: apply(state, command) };
}

describe("Delete during the deployment", () => {
  it("[army.delete#reserve] the general goes back to reserve; Player 2's Spear is removed", () => {
    const first = deleted(deploying("centre"), GENERAL_UNIT);
    expect(first.command.type).toBe("army.take-off");
    expect(reserveOf(first.after, 1)).toHaveLength(12);

    const second = deleted(first.after, SPEAR_UNIT);
    expect(second.command.type).toBe("units.remove");
    expect(armyOf(second.after, 2)).toBeUndefined();
  });

  it("[army.delete#reserve] the camp and the general go in the one take-off; the camp alone is removed", () => {
    const state = deploying("centre");

    expect(removeSelected(units(CAMP_UNIT, GENERAL_UNIT), state)).toEqual({
      type: "army.take-off",
      args: { unitIds: [CAMP_UNIT, GENERAL_UNIT], place: "reserve" },
    });
    expect(removeSelected(units(CAMP_UNIT), state)?.type).toBe("units.remove");
  });

  it("[army.delete#over] after the deployment the general is lost and 11 stands stay in reserve", () => {
    const { command, after } = deleted(deploying("done"), GENERAL_UNIT);

    expect(command).toEqual({
      type: "army.take-off",
      args: { unitIds: [GENERAL_UNIT], place: "lost" },
    });
    expect(reserveOf(after, 1)).toHaveLength(11);
    expect(lostOf(after, 1).map(({ troop }) => troop.general)).toEqual([true]);
  });

  it("[army.delete#reserve] Cut's remove is units.remove during the deployment too", () => {
    expect(removeCommand(units(GENERAL_UNIT))?.type).toBe("units.remove");
  });
});

function lostOf(state: GameState, seat: Seat) {
  return armyOf(state, seat)?.offTable.filter(({ place }) => place === "lost") ?? [];
}

/** Without armies: "Player 1" has the units "Spear" and "Camp", "Player 2" the unit "Knights". */
function spearCampKnights(state: GameState): GameState {
  const spear = { ...standAt("Sspear100000000000000", BASE, 0, 300), troop: { type: "spear" } };
  const knights = {
    ...standAt("Sknights0000000000000", BASE, 0, -300),
    troop: { type: "knights" },
  };
  return withCamp(
    withUnit(withUnit(state, SPEAR_1_UNIT, spear as Stand, 1), KNIGHTS_UNIT, knights as Stand, 2),
  );
}

describe("Delete after the deployment", () => {
  it("[army.delete-lost#both] one take-off as lost of both players' stands and the camp", () => {
    const state = spearCampKnights(triumphAt("done"));
    const { command, after } = deleted(state, SPEAR_1_UNIT, CAMP_UNIT, KNIGHTS_UNIT);

    expect(command).toEqual({
      type: "army.take-off",
      args: { unitIds: [SPEAR_1_UNIT, CAMP_UNIT, KNIGHTS_UNIT], place: "lost" },
    });
    expect(after.units).toEqual([]);
    expect(lostOf(after, 1).map(({ id }) => id)).toEqual(["Sspear100000000000000"]);
    expect(armyOf(after, 1)?.lostCamps).toEqual([{ id: "Scamp0000000000000000", camp: "camp" }]);
    expect(lostOf(after, 2).map(({ id }) => id)).toEqual(["Sknights0000000000000"]);
  });

  it("[army.delete-lost#both] a camp alone is lost too", () => {
    const state = spearCampKnights(triumphAt("done"));

    expect(removeSelected(units(CAMP_UNIT), state)).toEqual({
      type: "army.take-off",
      args: { unitIds: [CAMP_UNIT], place: "lost" },
    });
  });

  it("[army.delete-lost#both] selected stands and loose tokens are removed as before", () => {
    const state = spearCampKnights(triumphAt("done"));

    expect(removeSelected({ kind: "stands", ids: ["Sspear100000000000000"] }, state)?.type).toBe(
      "stands.remove",
    );
    expect(removeSelected({ kind: "loose", ids: ["T1"] }, state)?.type).toBe("loose.remove");
  });

  it("[army.delete-lost#no-battle] without a battle the general is removed and none is lost", () => {
    const { battle: _, ...state } = withGeneralPlaced(imported(triumphAt("done")));
    const { command, after } = deleted(state, GENERAL_UNIT);

    expect(command.type).toBe("units.remove");
    expect(reserveOf(after, 1)).toHaveLength(11);
    expect(lostOf(after, 1)).toEqual([]);
  });

  it("[army.delete-lost#cut] Cut's command is still units.remove, and leaves no armies", () => {
    const state = spearCampKnights(triumphAt("done"));
    const command = removeCommand(units(SPEAR_1_UNIT)) ?? expect.unreachable();

    expect(command.type).toBe("units.remove");
    expect(apply(state, command).armies).toBeUndefined();
  });
});

describe('"Take off the table"', () => {
  it("[army.menu#take-off] one army.take-off of both units, in selection order; only Lost with the camp", () => {
    const state = withCamp(
      withUnit(
        withUnit(
          triumphAt("done"),
          "Uknights0000000000000",
          { ...standAt("Sknights0000000000000", BASE, 100, 300), troop: { type: "knights" } },
          1,
        ),
        "Uspear100000000000000",
        { ...standAt("Sspear100000000000000", BASE, 0, 300), troop: { type: "spear" } },
        1,
      ),
    );
    const both = units("Uspear100000000000000", "Uknights0000000000000");

    expect(takeOffPlaces(both, state, { measureOn: false })).toEqual(["lost", "reserve", "aside"]);
    const command = takeOffCommand(both, state, "reserve") ?? expect.unreachable();
    expect(command).toEqual({
      type: "army.take-off",
      args: { unitIds: ["Uspear100000000000000", "Uknights0000000000000"], place: "reserve" },
    });
    const after = apply(state, command);
    expect(reserveOf(after, 1).map(({ id }) => id)).toEqual([
      "Sspear100000000000000",
      "Sknights0000000000000",
    ]);
    expect(takeOffPlaces(units(CAMP_UNIT), after, { measureOn: false })).toEqual(["lost"]);
  });

  it("[army.menu#take-off] none with nothing selected or in measure mode; only Lost with a camp among the units", () => {
    const state = deploying("centre");

    expect(takeOffPlaces(units(), state, { measureOn: false })).toEqual([]);
    expect(takeOffPlaces(units(GENERAL_UNIT, CAMP_UNIT), state, { measureOn: false })).toEqual([
      "lost",
    ]);
    expect(takeOffPlaces(units(GENERAL_UNIT), state, { measureOn: true })).toEqual([]);
    expect(takeOffPlaces(units(GENERAL_UNIT), state, { measureOn: false })).toEqual([
      "lost",
      "reserve",
      "aside",
    ]);
  });

  it("[army.menu#lost] without a battle, Lost takes the Spear and the camp off as lost", () => {
    const { battle: _, ...state } = spearCampKnights(triumphAt("done"));
    const command =
      takeOffCommand(units(SPEAR_1_UNIT, CAMP_UNIT), state, "lost") ?? expect.unreachable();

    expect(command).toEqual({
      type: "army.take-off",
      args: { unitIds: [SPEAR_1_UNIT, CAMP_UNIT], place: "lost" },
    });
    const after = apply(state, command);
    expect(armyOf(after, 1)?.offTable.map(({ id, place }) => [id, place])).toEqual([
      ["Sspear100000000000000", "lost"],
    ]);
    expect(armyOf(after, 1)?.lostCamps).toEqual([{ id: "Scamp0000000000000000", camp: "camp" }]);
  });
});
