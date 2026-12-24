import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import { encodeGameFile, readGameFile } from "#/game-file.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema, type Stand } from "#/model/game-state.ts";
import type { Seat } from "#/model/seat.ts";
import type { Unit } from "#/model/unit.ts";
import { type Army, type ArmyList, armyOf, reserveOf } from "#/triumph/army.ts";
import type { Troop } from "#/triumph/troop.ts";
import { okState, rejectedCode, standAt, unitOf } from "#test/fixtures.ts";

const BASE = { shape: "rect", width: 40, depth: 15 } as const;
const CAMP_BASE = { shape: "rect", width: 80, depth: 40 } as const;
const SPEAR: Troop = { type: "spear" };
const KNIGHTS: Troop = { type: "knights" };
const KNIGHTS_GENERAL: Troop = { type: "knights", general: true };
const KISH: ArmyList = { name: "Kish at dawn", cards: ["FC"] };

function standId(letter: string): string {
  return letter.repeat(21);
}

function unitId(letter: string): string {
  return `U${letter.repeat(20)}`;
}

type Placed = { unit: Unit; stands: Stand[] };

/** A one-stand unit, named after `letter`, of the player in `seat`. */
function placed(letter: string, seat: Seat, x: number, extra: Partial<Stand> = {}): Placed {
  const stand: Stand = { ...standAt(standId(letter), BASE, x), ...extra };
  const unit = unitOf(unitId(letter), [stand.id]);
  return { unit: seat === 1 ? unit : { ...unit, player: seat }, stands: [stand] };
}

function camp(letter: string, seat: Seat, x: number): Placed {
  const stand: Stand = { ...standAt(standId(letter), CAMP_BASE, x, 200), camp: "camp" };
  const unit = unitOf(unitId(letter), [stand.id], undefined, "Camp");
  return { unit: seat === 1 ? unit : { ...unit, player: seat }, stands: [stand] };
}

function reserve(letter: string, troop: Troop = SPEAR): Army["offTable"][number] {
  return { id: standId(letter), place: "reserve", troop };
}

function triumph(units: Placed[], armies?: Army[]): GameState {
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [],
    stands: units.flatMap(({ stands }) => stands),
    units: units.map(({ unit }) => unit),
    rolls: [],
    ...(armies === undefined ? {} : { armies }),
    game: "triumph",
  };
}

function valid(state: GameState): GameState {
  const decoded = decodeJson(GameStateSchema, encodeJson(GameStateSchema, state));
  if (!decoded.ok) {
    throw new Error(decoded.error.message);
  }
  expect(decoded.value).toEqual(state);
  return state;
}

function newStands(...letters: string[]) {
  return letters.map((letter) => ({ id: standId(letter), troop: SPEAR }));
}

function importFor(seat: Seat, ...letters: string[]): Command {
  return { type: "army.import", args: { seat, list: KISH, stands: newStands(...letters) } };
}

function place(...units: Placed[]): Command {
  return { type: "army.place", args: { units } };
}

function takeOff(letters: string[], where: "reserve" | "aside" = "reserve"): Command {
  return { type: "army.take-off", args: { unitIds: letters.map(unitId), place: where } };
}

function generals(state: GameState): string[] {
  const onTable = state.stands.filter(({ troop }) => troop?.general === true);
  const offTable = (state.armies ?? [])
    .flatMap((army) => army.offTable)
    .filter(({ troop }) => troop.general === true);
  return [...onTable, ...offTable].map(({ id }) => id);
}

describe("importing an army", () => {
  it("[army.import#replace] replaces Player 1's units, camp and reserve; one undo brings them back", () => {
    const before = triumph(
      [
        placed("A", 1, -300, { troop: SPEAR }),
        placed("B", 1, -200, { troop: SPEAR }),
        camp("C", 1, -300),
        placed("K", 2, 300, { troop: KNIGHTS }),
      ],
      [{ seat: 1, offTable: [reserve("R")] }],
    );
    const store = createGameStore(before);

    expect(store.dispatch(importFor(1, "X", "Y", "Z")).ok).toBe(true);
    const after = valid(store.getState());
    expect(after.units.map(({ id }) => id)).toEqual([unitId("K")]);
    expect(after.stands.map(({ id }) => id)).toEqual([standId("K")]);
    expect(after.armies).toEqual([
      { seat: 1, list: KISH, offTable: [reserve("X"), reserve("Y"), reserve("Z")] },
    ]);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
  });

  it("keeps the other player's army", () => {
    const theirs: Army = { seat: 2, list: { name: "Late", cards: [] }, offTable: [reserve("R")] };
    const after = okState(applyCommand(triumph([], [theirs]), importFor(1, "X")));

    expect(after.armies).toEqual([{ seat: 1, list: KISH, offTable: [reserve("X")] }, theirs]);
  });

  it("may use again the IDs of the army it replaces", () => {
    const before = triumph(
      [placed("A", 1, 0, { troop: SPEAR })],
      [{ seat: 1, offTable: [reserve("R")] }],
    );
    const after = valid(okState(applyCommand(before, importFor(1, "A", "R"))));

    expect(reserveOf(after, 1).map(({ id }) => id)).toEqual([standId("A"), standId("R")]);
  });

  it("[army.import#errors] refuses an unknown seat, an ID in use and a repeated ID", () => {
    const before = triumph([placed("S", 2, 0, { troop: SPEAR })]);

    expect(rejectedCode(before, importFor(3, "X"))).toBe("player-not-found");
    expect(rejectedCode(before, importFor(1, "S"))).toBe("duplicate-id");
    expect(rejectedCode(before, importFor(1, "X", "X"))).toBe("duplicate-id");
  });
});

describe("placing stands from the reserve", () => {
  const reserved = () => triumph([], [{ seat: 1, offTable: [reserve("A"), reserve("B")] }]);

  it("[army.place#one] puts A on the table and leaves B in reserve; one undo puts A back first", () => {
    const before = reserved();
    const store = createGameStore(before);

    expect(store.dispatch(place(placed("A", 1, 0, { troop: SPEAR }))).ok).toBe(true);
    const after = valid(store.getState());
    expect(after.stands.map(({ id }) => id)).toEqual([standId("A")]);
    expect(reserveOf(after, 1)).toEqual([reserve("B")]);

    expect(store.undo()).toBe(true);
    expect(reserveOf(store.getState(), 1)).toEqual([reserve("A"), reserve("B")]);
  });

  it("gives the stand the troop and base of the args", () => {
    const placedAs = placed("A", 1, 0, { troop: KNIGHTS });
    const after = okState(applyCommand(reserved(), place(placedAs)));

    expect(after.stands).toEqual(placedAs.stands);
  });

  it("[army.place#errors] refuses another's stand, one set aside, and an overlap", () => {
    const before = triumph(
      [placed("P", 2, 0, { troop: KNIGHTS })],
      [{ seat: 1, offTable: [reserve("A"), { ...reserve("B"), place: "aside" }] }],
    );

    expect(rejectedCode(before, place(placed("A", 2, 300, { troop: SPEAR })))).toBe(
      "not-in-reserve",
    );
    expect(rejectedCode(before, place(placed("B", 1, 300, { troop: SPEAR })))).toBe(
      "not-in-reserve",
    );
    expect(rejectedCode(before, place(placed("A", 1, 0, { troop: SPEAR })))).toBe("stand-overlap");
  });

  it("refuses a stand placed twice with the error of unit.add", () => {
    const twice = place(placed("A", 1, 0, { troop: SPEAR }), {
      ...placed("A", 1, 300, { troop: SPEAR }),
      unit: unitOf(unitId("Z"), [standId("A")]),
    });

    expect(rejectedCode(reserved(), twice)).toBe("duplicate-id");
  });

  it("keeps a placed general the general", () => {
    const before = triumph([], [{ seat: 1, offTable: [reserve("A", KNIGHTS_GENERAL)] }]);
    const after = okState(
      applyCommand(before, place(placed("A", 1, 0, { troop: KNIGHTS_GENERAL }))),
    );

    expect(generals(after)).toEqual([standId("A")]);
  });
});

describe("taking units off the table", () => {
  const generalAndCamp = () =>
    triumph([placed("A", 2, 0, { troop: KNIGHTS_GENERAL }), camp("C", 2, 300)]);

  it("[army.take-off#both] keeps the general in reserve and only removes the camp", () => {
    const after = valid(okState(applyCommand(generalAndCamp(), takeOff(["A", "C"]))));

    expect(after.units).toEqual([]);
    expect(after.stands).toEqual([]);
    expect(after.armies).toEqual([{ seat: 2, offTable: [reserve("A", KNIGHTS_GENERAL)] }]);
  });

  it("[army.take-off#last] leaves no armies field once A is placed again", () => {
    const off = okState(applyCommand(generalAndCamp(), takeOff(["A", "C"])));
    const after = valid(
      okState(applyCommand(off, place(placed("A", 2, 0, { troop: KNIGHTS_GENERAL })))),
    );

    expect(after).not.toHaveProperty("armies");
  });

  it("adds the stands to the end of the army, in the order of the args, with the place", () => {
    const before = triumph(
      [placed("A", 1, 0, { troop: SPEAR }), placed("B", 1, 100, { troop: KNIGHTS })],
      [{ seat: 1, list: KISH, offTable: [reserve("R")] }],
    );
    const after = valid(okState(applyCommand(before, takeOff(["B", "A"], "aside"))));

    expect(armyOf(after, 1)).toEqual({
      seat: 1,
      list: KISH,
      offTable: [
        reserve("R"),
        { id: standId("B"), place: "aside", troop: KNIGHTS },
        { id: standId("A"), place: "aside", troop: SPEAR },
      ],
    });
  });

  it("refuses the unit lists that units.remove refuses", () => {
    const before = generalAndCamp();

    expect(rejectedCode(before, takeOff([]))).toBe("invalid-unit-list");
    expect(rejectedCode(before, takeOff(["A", "A"]))).toBe("invalid-unit-list");
    expect(rejectedCode(before, takeOff(["Z"]))).toBe("unit-not-found");
  });
});

describe("a general off the table", () => {
  const generalInReserve = (...units: Placed[]) =>
    triumph(units, [{ seat: 1, offTable: [reserve("A", KNIGHTS_GENERAL)] }]);

  it("[army.general#replaced] makes the reserve general ordinary when B becomes the general; one undo reverses both", () => {
    const before = generalInReserve(placed("B", 1, 0, { troop: SPEAR }));
    const store = createGameStore(before);

    const command: Command = {
      type: "stand.set-general",
      args: { standId: standId("B"), general: true },
    };
    expect(store.dispatch(command).ok).toBe(true);
    expect(generals(valid(store.getState()))).toEqual([standId("B")]);
    expect(reserveOf(store.getState(), 1)).toEqual([reserve("A", KNIGHTS)]);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
  });

  it("makes the reserve general ordinary when a general is added", () => {
    const added = placed("B", 1, 0, { troop: KNIGHTS_GENERAL });
    const after = okState(applyCommand(generalInReserve(), { type: "unit.add", args: added }));

    expect(generals(after)).toEqual([standId("B")]);
  });

  it("makes a general handed over ordinary when the player's general is in reserve", () => {
    const before = generalInReserve(placed("B", 2, 0, { troop: KNIGHTS_GENERAL }));
    const after = okState(
      applyCommand(before, {
        type: "units.set-player",
        args: { unitIds: [unitId("B")], player: 1 },
      }),
    );

    expect(generals(after)).toEqual([standId("A")]);
  });

  it("leaves the other players' reserve generals alone", () => {
    const before = triumph(
      [],
      [
        { seat: 1, offTable: [reserve("A", KNIGHTS_GENERAL)] },
        { seat: 2, offTable: [reserve("D", KNIGHTS_GENERAL)] },
      ],
    );
    const added = placed("B", 1, 0, { troop: KNIGHTS_GENERAL });
    const after = okState(applyCommand(before, { type: "unit.add", args: added }));

    expect(generals(after)).toEqual([standId("B"), standId("D")]);
  });
});

describe("a player with an army stays", () => {
  it("[army.players#reserve] refuses to drop Player 2, whose only stand is in reserve", () => {
    const before = triumph([], [{ seat: 2, offTable: [reserve("A")] }]);
    const command: Command = {
      type: "players.set",
      args: { players: [{ seat: 1, name: "Ann", colour: "red" }] },
    };

    expect(rejectedCode(before, command)).toBe("player-has-units");
  });
});

describe("the army commands in a game file", () => {
  const commands: Command[] = [
    importFor(1, "A", "B"),
    place(placed("A", 1, 0, { troop: SPEAR })),
    takeOff(["A"], "aside"),
  ];

  it("saves, loads and replays to the same state, undoing and redoing through them", () => {
    const store = createGameStore(triumph([]));
    for (const command of commands) {
      expect(store.dispatch(command).ok).toBe(true);
      valid(store.getState());
    }
    const final = store.getState();

    const read = readGameFile(encodeGameFile(store.getHistory()));
    if (!read.ok) {
      throw new Error(read.error.code);
    }
    expect(read.replayed.states.at(-1)).toEqual(final);

    const loaded = createGameStore(triumph([]));
    loaded.load(read.replayed);
    expect(loaded.getState()).toEqual(final);
    for (const _ of commands) {
      expect(loaded.undo()).toBe(true);
    }
    expect(loaded.getState()).toEqual(triumph([]));
    for (const _ of commands) {
      expect(loaded.redo()).toBe(true);
    }
    expect(loaded.getState()).toEqual(final);
  });
});
