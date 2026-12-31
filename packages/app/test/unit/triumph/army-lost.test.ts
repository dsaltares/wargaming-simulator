import { applyCommand } from "@wargaming/core/apply-command.ts";
import { encodeGameFile, readGameFile } from "@wargaming/core/game-file.ts";
import { createGameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { okState } from "@wargaming/core/test/fixtures.ts";
import { withArmy } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import { type ArmyPart, type ArmySection, armyParts } from "#/logic/triumph/army-panel.ts";
import { LOST_CAMP_ID, sampleWithLosses } from "#test/fixtures/triumph-losses.ts";
import { importSample, newTriumphGame, placeGeneral } from "#test/fixtures/triumph-sample.ts";

function partOf(game: GameState, index: number): ArmyPart {
  const part = armyParts(game)[index];
  if (part === undefined) {
    throw new Error(`no part ${index}`);
  }
  return part;
}

const headings = (part: ArmyPart) =>
  part.kind === "none" ? [] : part.sections.map(({ heading }) => heading);

function lostOf(game: GameState, index = 0): ArmySection | undefined {
  const part = partOf(game, index);
  return part.kind === "army" ? part.sections.find(({ place }) => place === "lost") : undefined;
}

function lostRow(game: GameState, name: string) {
  const row = lostOf(game)?.rows.find((each) => each.name === name);
  if (row === undefined) {
    throw new Error(`no lost row ${name}`);
  }
  return row;
}

describe('the "Lost" section of the "Armies" panel', () => {
  it("[army.lost-section#rows] a lost general, two Horde and a camp, between On the table and Reserve", () => {
    const game = sampleWithLosses();
    const rows = lostOf(game)?.rows ?? [];

    expect(headings(partOf(game, 0))).toEqual([
      "Lost: 4 stands, 17 of 16 points",
      "Reserve: 9 stands, 33.5 points",
    ]);
    expect(rows.map(({ name, count, button }) => [name, count, button])).toEqual([
      ["Chariots, general", 1, "back-to-reserve"],
      ["Horde", 2, "back-to-reserve"],
      ["Fortified Camp", 1, "remove"],
    ]);
    expect(rows.map(({ details }) => details)).toEqual([
      "Chariots with 2 crew · Battle line · 5 points each",
      "Battle line · 2 points each",
      "8 points each",
    ]);
    expect(rows[2]?.standIds).toEqual([LOST_CAMP_ID]);
    expect(partOf(game, 1)).toMatchObject({
      kind: "army",
      name: "Player 2",
      onTable: "On the table: 1 stand, 4 points",
    });
    expect(lostOf(game, 1)).toBeUndefined();
  });

  it("[army.lost-section#mistakes] a Horde back to reserve and the camp removed", () => {
    const game = sampleWithLosses();
    const horde = lostRow(game, "Horde").standIds.slice(0, 1);
    const back = okState(
      applyCommand(game, { type: "army.set-place", args: { standIds: horde, place: "reserve" } }),
    );
    expect(headings(partOf(back, 0))[0]).toBe("Lost: 3 stands, 15 of 16 points");

    const removed = okState(
      applyCommand(back, { type: "army.discard", args: { standIds: [LOST_CAMP_ID] } }),
    );

    expect(headings(partOf(removed, 0))).toEqual([
      "Lost: 2 stands, 7 of 16 points",
      "Reserve: 10 stands, 35.5 points",
    ]);
  });

  it("is absent once nothing is lost, and shows for a player with only a lost camp", () => {
    const onlyCamp = withArmy(newTriumphGame(), {
      seat: 2,
      offTable: [],
      lostCamps: [{ id: LOST_CAMP_ID, camp: "camp" }],
    });

    expect(partOf(onlyCamp, 1)).toMatchObject({ kind: "army", name: "Player 2" });
    expect(headings(partOf(onlyCamp, 1))).toEqual([
      "Lost: 1 stand, 8 of 16 points",
      "Reserve: 0 stands, 0 points",
    ]);
    expect(lostOf(onlyCamp, 1)?.rows.map(({ name }) => name)).toEqual(["Camp"]);
  });

  it("gives two lost camps of one kind a row each", () => {
    const second = "G".repeat(21);
    const game = withArmy(newTriumphGame(), {
      seat: 1,
      offTable: [],
      lostCamps: [
        { id: LOST_CAMP_ID, camp: "pack-camels" },
        { id: second, camp: "pack-camels" },
      ],
    });

    expect(lostOf(game)?.rows.map(({ name, count, standIds }) => [name, count, standIds])).toEqual([
      ["Pack Trains (camels)", 1, [LOST_CAMP_ID]],
      ["Pack Trains (camels)", 1, [second]],
    ]);
    expect(headings(partOf(game, 0))[0]).toBe("Lost: 2 stands, 16 of 16 points");
  });

  it("doesn't say what lost bowmen can support", () => {
    const game = withArmy(newTriumphGame(), {
      seat: 1,
      offTable: [{ id: "A".repeat(21), place: "lost", troop: { type: "archers" } }],
    });

    expect(lostRow(game, "Archers")).not.toHaveProperty("support");
    expect(headings(partOf(game, 0))[0]).toBe("Lost: 1 stand, 4 of 16 points");
  });

  it("follows undo, redo and a loaded game", () => {
    const store = createGameStore(newTriumphGame());
    store.dispatch(importSample());
    store.dispatch(placeGeneral(store.getState()));
    const unitIds = store
      .getState()
      .units.slice(-1)
      .map(({ id }) => id);
    expect(store.dispatch({ type: "army.take-off", args: { unitIds, place: "lost" } }).ok).toBe(
      true,
    );
    const lost = store.getState();
    expect(lostOf(lost)?.heading).toBe("Lost: 1 stand, 5 of 16 points");

    store.undo();
    expect(lostOf(store.getState())).toBeUndefined();
    store.redo();
    expect(lostOf(store.getState())?.heading).toBe("Lost: 1 stand, 5 of 16 points");

    const read = readGameFile(encodeGameFile(store.getHistory()));
    const loaded = read.ok ? read.replayed.states.at(-1) : undefined;
    expect(loaded === undefined ? [] : armyParts(loaded)).toEqual(armyParts(lost));
  });
});
