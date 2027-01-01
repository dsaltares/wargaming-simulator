import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import { encodeGameFile, readGameFile } from "@wargaming/core/game-file.ts";
import { record, startHistory } from "@wargaming/core/history.ts";
import { type GameState, GameStateSchema, type Stand } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { okState, standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { type Army, withArmy } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import {
  type ArmyPart,
  type ArmyRow,
  armyParts,
  armyRows,
  campToGarrison,
  NO_ARMY_TEXT,
  victoryText,
} from "#/logic/triumph/army-panel.ts";
import { armyPlaceArgs } from "#/logic/triumph/army-place.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { annAndBo } from "#test/fixtures/triumph-armies.ts";
import { BO_CAMP_UNIT, boAboutToLose } from "#test/fixtures/triumph-losses.ts";
import {
  counter,
  importSample,
  newTriumphGame,
  placeGeneral,
  sampleList,
} from "#test/fixtures/triumph-sample.ts";

function imported(): GameState {
  return okState(applyCommand(newTriumphGame(), importSample()));
}

function partOf(game: GameState, index: number): ArmyPart {
  const part = armyParts(game)[index];
  if (part === undefined) {
    throw new Error(`no part ${index}`);
  }
  return part;
}

function headings(part: ArmyPart): string[] {
  return part.kind === "none" ? [] : part.sections.map(({ heading }) => heading);
}

describe('the "Armies" panel', () => {
  it("[army.panel-army#imported] reads the imported list for Player 1 and no army for Player 2", () => {
    const game = imported();

    expect(partOf(game, 0)).toMatchObject({
      kind: "army",
      name: "Player 1",
      listName: "Kish at dawn",
      cards:
        "Battle cards: Deployment Dismounting, Fortified Camp, Sword-Fighting Cavalry, Shower Shooting",
      onTable: "On the table: 0 stands, 0 points",
    });
    expect(headings(partOf(game, 0))).toEqual(["Reserve: 12 stands, 42.5 points"]);
    expect(partOf(game, 1)).toEqual({
      kind: "none",
      seat: 2,
      name: "Player 2",
      text: NO_ARMY_TEXT,
    });
    expect(NO_ARMY_TEXT).toBe('No army. Import a list in "Players…".');
  });

  it("[army.panel-army#imported] after the general is placed it reads 1 stand on the table", () => {
    const game = imported();
    const placed = okState(applyCommand(game, placeGeneral(game)));

    expect(partOf(placed, 0)).toMatchObject({ onTable: "On the table: 1 stand, 5 points" });
    expect(headings(partOf(placed, 0))).toEqual(["Reserve: 11 stands, 37.5 points"]);
  });

  it("[army.panel-rows#sample] the reserve's rows, in order, with their details", () => {
    const part = partOf(imported(), 0);
    const rows = part.kind === "army" ? (part.sections[0]?.rows ?? []) : [];

    expect(rows.map(({ name, count }) => [name, count])).toEqual([
      ["Chariots, general", 1],
      ["Chariots", 2],
      ["Light Foot", 1],
      ["Rabble", 1],
      ["Raiders", 2],
      ["Knights", 3],
      ["Horde", 2],
    ]);
    expect(rows[0]?.details).toBe("Chariots with 2 crew · Battle line · 5 points each");
    expect(rows[5]?.details).toBe("Noble knights · Half battle line · 3.5 points each");
    expect(rows[6]?.details).toBe("Battle line · 2 points each");
    expect(rows.flatMap(({ standIds }) => standIds)).toHaveLength(12);
  });

  it("shows set aside stands and garrisons in their own sections, each garrison in a row of its own", () => {
    const game = annAndBo();
    const [army] = game.armies ?? [];
    const offTable: Army["offTable"] = (army?.offTable ?? []).map((stand, index) => {
      if (index < 2) {
        return { ...stand, place: "aside" };
      }
      return index < 4 ? { ...stand, place: "garrison", camp: `C${index}` } : stand;
    });

    const rows = armyRows(offTable.filter(({ place }) => place === "garrison"));

    expect(rows.map(({ count }) => count)).toEqual([1, 1]);
    expect(
      headings(
        partOf({ ...game, armies: [{ seat: 1, list: { name: "Ur", cards: [] }, offTable }] }, 0),
      ),
    ).toEqual([
      "Reserve: 7 stands, 28 points",
      "Set aside: 2 stands, 8 points",
      "Garrison: 2 stands, 8 points",
    ]);
  });

  it("counts a player's troops on the table without an army, but not their camp", () => {
    const part = partOf(annAndBo(), 1);

    expect(part).toMatchObject({
      kind: "army",
      name: "Bo",
      onTable: "On the table: 1 stand, 4 points",
    });
    expect(part).not.toHaveProperty("listName");
    expect(part).not.toHaveProperty("cards");
    expect(headings(part)).toEqual(["Reserve: 0 stands, 0 points"]);
    expect(partOf(annAndBo(), 0)).toMatchObject({ onTable: "On the table: 3 stands, 12 points" });
  });

  it("keeps unequal troops apart: a general, an ally or another note makes a row", () => {
    const stand = (id: string, troop: Army["offTable"][number]["troop"]) =>
      ({ id, place: "reserve", troop }) as const;
    const rows = armyRows([
      stand("a", { type: "spear" }),
      stand("b", { type: "spear", ally: true }),
      stand("c", { type: "spear" }),
      stand("d", { type: "spear", note: "Hoplites" }),
    ]);

    expect(rows.map(({ count, details }) => [count, details])).toEqual([
      [2, "4 points each"],
      [1, "Ally · 4 points each"],
      [1, "Hoplites · 4 points each"],
    ]);
  });
});

const C0 = `C${"0".repeat(20)}`;
const C1 = `C${"0".repeat(19)}1`;
const R = (index: number) => `R${String(index).padStart(20, "0")}`;

/** `annAndBo` with a second camp for "Ann", "Camp 2", and one for "Bo". */
function twoCamps(): GameState {
  const game = annAndBo();
  const base = { shape: "rect", width: 80, depth: 40 } as const;
  const second: Stand = { ...standAt(C1, base, 900, 400), camp: "camp" };
  const bos: Stand = { ...standAt(`D${"0".repeat(20)}`, base, 900, -400), camp: "camp" };
  return {
    ...game,
    stands: [...game.stands, second, bos],
    units: [
      ...game.units,
      unitOf(`U${"0".repeat(19)}8`, [second.id], undefined, "Camp 2"),
      { ...unitOf(`U${"0".repeat(19)}9`, [bos.id], undefined, "Camp"), player: 2 },
    ],
  };
}

function garrison(game: GameState, stand: string, camp: string): GameState {
  return okState(
    applyCommand(game, {
      type: "army.set-place",
      args: { standIds: [stand], place: "garrison", camp },
    }),
  );
}

function rowsOf(game: GameState, place: string): ArmyRow[] {
  const part = partOf(game, 0);
  return part.kind === "army"
    ? (part.sections.find((section) => section.place === place)?.rows ?? [])
    : [];
}

describe('"Set aside" and "Garrison camp" in the panel', () => {
  it("[army.garrison-button#camp] the second garrison goes to the second camp, and each row names its camp's unit", () => {
    const game = twoCamps();
    expect(campToGarrison(game, 1)).toBe(C0);

    const first = garrison(game, R(0), C0);
    expect(campToGarrison(first, 1)).toBe(C1);
    const both = garrison(first, R(1), C1);

    expect(campToGarrison(both, 1)).toBeUndefined();
    expect(rowsOf(both, "garrison").map(({ name, camp }) => [name, camp])).toEqual([
      ["Spear", "in Camp"],
      ["Spear", "in Camp 2"],
    ]);
    expect(campToGarrison(both, 2)).toBe(`D${"0".repeat(20)}`);
  });

  it("[army.garrison-button#camp] a player without a camp on the table has none to garrison", () => {
    expect(campToGarrison(annAndBo(), 2)).toBeUndefined();
  });

  it("[army.garrison-button#camp] deleting a garrisoned camp puts its garrison back under Reserve", () => {
    const game = garrison(annAndBo(), R(0), C0);
    expect(headings(partOf(game, 0))).toEqual([
      "Reserve: 10 stands, 40 points",
      "Garrison: 1 stand, 4 points",
    ]);

    const removed = okState(
      applyCommand(game, { type: "units.remove", args: { unitIds: [`U${"0".repeat(19)}3`] } }),
    );

    expect(headings(partOf(removed, 0))).toEqual(["Reserve: 11 stands, 44 points"]);
    expect(rowsOf(removed, "reserve").flatMap(({ standIds }) => standIds)).toContain(R(0));
  });

  it("[army.aside-button#bowmen] set aside Skirmishers, Archers and Bow Levy can support their type's cost in stands", () => {
    const aside = (type: "skirmishers" | "archers" | "bow-levy" | "spear", halfPoints?: number) =>
      ({
        id: type,
        place: "aside",
        troop: halfPoints === undefined ? { type } : { type, halfPoints },
      }) as const;
    const game: GameState = {
      ...annAndBo(),
      armies: [
        {
          seat: 1,
          offTable: [
            aside("skirmishers", 9),
            aside("archers"),
            aside("bow-levy"),
            aside("spear"),
            { id: "reserve", place: "reserve", troop: { type: "skirmishers" } },
          ],
        },
      ],
    };

    expect(rowsOf(game, "aside").map(({ support }) => support)).toEqual([
      "Each can support 3 stands.",
      "Each can support 4 stands.",
      "Each can support 2 stands.",
      undefined,
    ]);
    expect(rowsOf(game, "reserve")[0]).not.toHaveProperty("support");
  });
});

describe("a stand set aside and brought back", () => {
  it("[army.aside-button#bowmen] once placed it keeps its troop, and the points add up", () => {
    const troop = { type: "spear", halfPoints: 9, note: "Hoplites" } as const;
    const setPlace = (place: "aside" | "reserve"): Command => ({
      type: "army.set-place",
      args: { standIds: [R(0)], place },
    });
    const start = withArmy(newTriumphGame(), {
      seat: 1,
      offTable: [
        { id: R(0), place: "reserve", troop },
        { id: R(1), place: "reserve", troop: { type: "horde" } },
      ],
    });

    const aside = okState(applyCommand(start, setPlace("aside")));
    expect(headings(partOf(aside, 0))).toEqual([
      "Reserve: 1 stand, 2 points",
      "Set aside: 1 stand, 4.5 points",
    ]);

    const back = okState(applyCommand(aside, setPlace("reserve")));
    expect(headings(partOf(back, 0))).toEqual(["Reserve: 2 stands, 6.5 points"]);

    const newId = () => `U${"0".repeat(20)}`;
    const args = armyPlaceArgs(back, { seat: 1, standIds: [R(0)] }, { x: 0, y: 0 }, newId);
    if (args === "no-room") {
      throw new Error("no room");
    }
    const placed = okState(applyCommand(back, { type: "army.place", args }));
    expect(partOf(placed, 0)).toMatchObject({ onTable: "On the table: 1 stand, 4.5 points" });
    expect(headings(partOf(placed, 0))).toEqual(["Reserve: 1 stand, 2 points"]);
    expect(placed.stands.map((stand) => [stand.id, stand.troop])).toEqual([[R(0), troop]]);
  });
});

describe("the parts as the game changes", () => {
  it("follow undo, redo, a loaded game and a renamed player", () => {
    const store = createAppStore(newTriumphGame());
    const lists = () =>
      armyParts(store.getState()).map((part) =>
        part.kind === "none" ? [part.name, null] : [part.name, part.listName],
      );
    expect(store.dispatch(importSample()).ok).toBe(true);
    const first = [
      ["Player 1", "Kish at dawn"],
      ["Player 2", null],
    ];
    expect(lists()).toEqual(first);

    store.undo();
    expect(lists()).toEqual([
      ["Player 1", null],
      ["Player 2", null],
    ]);
    store.redo();
    expect(lists()).toEqual(first);

    const second = armyImportCommand(2, sampleList(), counter("T"));
    store.replace(okState(applyCommand(store.getState(), second)));
    const players = playersOf(store.getState()).map((player) =>
      player.seat === 1 ? { ...player, name: "Ann" } : player,
    );
    expect(store.dispatch({ type: "players.set", args: { players } }).ok).toBe(true);
    expect(lists()).toEqual([
      ["Ann", "Kish at dawn"],
      ["Player 2", "Kish at dawn"],
    ]);
  });
});

describe("an army saved and loaded", () => {
  it("keeps stands in reserve, set aside and in a garrison, in the commands and in the initial state", () => {
    const commands: Command[] = [
      { type: "army.set-place", args: { standIds: [R(0)], place: "garrison", camp: C0 } },
      { type: "army.set-place", args: { standIds: [R(1), R(2)], place: "aside" } },
    ];
    const history = commands.reduce(record, startHistory(annAndBo()));
    const final = commands.reduce(
      (game, command) => okState(applyCommand(game, command)),
      annAndBo(),
    );

    const read = readGameFile(encodeGameFile(history));
    const fromFinal = readGameFile(encodeGameFile(startHistory(final)));

    expect(read.ok && read.replayed.states.at(-1)).toEqual(final);
    expect(fromFinal.ok && fromFinal.replayed.states.at(-1)).toEqual(final);
    expect(headings(partOf(final, 0))).toEqual([
      "Reserve: 8 stands, 32 points",
      "Set aside: 2 stands, 8 points",
      "Garrison: 1 stand, 4 points",
    ]);
  });
});

const LOSE_BO_CAMP: Command = {
  type: "army.take-off",
  args: { unitIds: [BO_CAMP_UNIT], place: "lost" },
};

const ANN_MEETS_IT =
  "Ann meets the victory condition: Bo has lost 24 points, and Ann 4 points. It counts at the end of a turn.";

describe("the victory condition in the panel", () => {
  it("[army.victory#panel] appears once Bo has lost 16 points", () => {
    const before = boAboutToLose();
    expect(GameStateSchema.safeParse(before).success).toBe(true);
    const after = okState(applyCommand(before, LOSE_BO_CAMP));

    expect(victoryText(before)).toBeUndefined();
    expect(victoryText(after)).toBe(ANN_MEETS_IT);
  });

  it("[army.victory#panel] names the players as they are named now", () => {
    const after = okState(applyCommand(boAboutToLose(), LOSE_BO_CAMP));
    const renamed = {
      ...after,
      players: [
        { seat: 1, name: "Nebuchadnezzar of Babylon", colour: "red" },
        { seat: 2, name: "Bo", colour: "blue" },
      ],
    } satisfies GameState;

    expect(victoryText(renamed)).toBe(
      "Nebuchadnezzar of Babylon meets the victory condition: Bo has lost 24 points, and Nebuchadnezzar of Babylon 4 points. It counts at the end of a turn.",
    );
  });

  it("[army.victory#panel] reads the same in a saved and loaded game", () => {
    const history = record(startHistory(boAboutToLose()), LOSE_BO_CAMP);

    const read = readGameFile(encodeGameFile(history));
    const loaded = read.ok ? read.replayed.states.at(-1) : undefined;

    expect(loaded && victoryText(loaded)).toBe(ANN_MEETS_IT);
  });
});
