import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { encodeGameFile, readGameFile } from "#/game-file.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema, type Stand } from "#/model/game-state.ts";
import type { Seat } from "#/model/seat.ts";
import { withToken } from "#/model/tokens.ts";
import type { Unit } from "#/model/unit.ts";
import { type Army, type ArmyList, armyOf, garrisonOf, reserveOf } from "#/triumph/army.ts";
import type { CampKindId } from "#/triumph/camp.ts";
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

function camp(letter: string, seat: Seat, x: number, kind: CampKindId = "camp"): Placed {
  const stand: Stand = { ...standAt(standId(letter), CAMP_BASE, x, 200), camp: kind };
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

function takeOff(letters: string[], where: "reserve" | "aside" | "lost" = "reserve"): Command {
  return { type: "army.take-off", args: { unitIds: letters.map(unitId), place: where } };
}

function setPlace(
  letters: string[],
  where: "reserve" | "aside" | "garrison",
  campLetter?: string,
): Command {
  const standIds = letters.map(standId);
  return campLetter === undefined
    ? { type: "army.set-place", args: { standIds, place: where } }
    : { type: "army.set-place", args: { standIds, place: where, camp: standId(campLetter) } };
}

function discard(...letters: string[]): Command {
  return { type: "army.discard", args: { standIds: letters.map(standId) } };
}

function lost(letter: string, troop: Troop = SPEAR): Army["offTable"][number] {
  return { id: standId(letter), place: "lost", troop };
}

function garrison(letter: string, campLetter: string): Army["offTable"][number] {
  return { id: standId(letter), place: "garrison", camp: standId(campLetter), troop: SPEAR };
}

function garrisoned({ unit, stands }: Placed): Placed {
  return { unit: withToken(unit, "garrisoned", 1), stands };
}

function tokensOf(state: GameState, letter: string): Unit["tokens"] {
  return state.units.find(({ id }) => id === unitId(letter))?.tokens;
}

const GARRISONED = [{ kind: "garrisoned", count: 1 }];

function commandErrorOf(text: string) {
  const decoded = decodeJson(CommandSchema, text);
  return decoded.ok ? undefined : { code: decoded.error.code, path: decoded.error.path };
}

function roundTrip(text: string): string {
  const decoded = decodeJson(CommandSchema, text);
  if (!decoded.ok) {
    throw new Error(decoded.error.message);
  }
  return encodeJson(CommandSchema, decoded.value);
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

  it("[army.take-off#lost] loses A and C of both players; one undo brings back both units and no army for Player 2", () => {
    const before = triumph(
      [placed("A", 1, 0, { troop: SPEAR }), placed("C", 2, 300, { troop: KNIGHTS })],
      [{ seat: 1, list: KISH, offTable: [reserve("B")] }],
    );
    const store = createGameStore(before);

    expect(store.dispatch(takeOff(["C", "A"], "lost")).ok).toBe(true);
    const after = valid(store.getState());
    expect(after.units).toEqual([]);
    expect(after.armies).toEqual([
      { seat: 1, list: KISH, offTable: [reserve("B"), lost("A")] },
      { seat: 2, offTable: [lost("C", KNIGHTS)] },
    ]);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
    expect(armyOf(store.getState(), 2)).toBeUndefined();
  });

  it("puts the lost camps of both players in their own lostCamps, whatever the order of the units", () => {
    const before = triumph([
      camp("C", 1, -300, "fortified-camp"),
      camp("D", 2, 300, "pack-camels"),
      camp("E", 1, 0),
    ]);
    const after = valid(okState(applyCommand(before, takeOff(["D", "E", "C"], "lost"))));

    expect(after.stands).toEqual([]);
    expect(after.armies).toEqual([
      {
        seat: 1,
        offTable: [],
        lostCamps: [
          { id: standId("E"), camp: "camp" },
          { id: standId("C"), camp: "fortified-camp" },
        ],
      },
      { seat: 2, offTable: [], lostCamps: [{ id: standId("D"), camp: "pack-camels" }] },
    ]);
  });

  it("keeps a lost general the general, until another is set", () => {
    const before = triumph([
      placed("A", 1, 0, { troop: KNIGHTS_GENERAL }),
      placed("B", 1, 300, { troop: SPEAR }),
    ]);
    const off = valid(okState(applyCommand(before, takeOff(["A"], "lost"))));
    expect(generals(off)).toEqual([standId("A")]);

    const command: Command = {
      type: "stand.set-general",
      args: { standId: standId("B"), general: true },
    };
    const after = valid(okState(applyCommand(off, command)));
    expect(generals(after)).toEqual([standId("B")]);
    expect(armyOf(after, 1)?.offTable).toEqual([lost("A", KNIGHTS)]);
  });
});

describe("losing a camp", () => {
  const garrisonedFortifiedCamp = () =>
    triumph(
      [garrisoned(camp("C", 1, 0, "fortified-camp"))],
      [{ seat: 1, offTable: [garrison("A", "C"), reserve("B")] }],
    );

  it("[army.lose-camp#garrison] loses C and A, keeps B in reserve; one undo brings back the camp, its token and A in it", () => {
    const before = garrisonedFortifiedCamp();
    const store = createGameStore(before);

    expect(store.dispatch(takeOff(["C"], "lost")).ok).toBe(true);
    const after = valid(store.getState());
    expect(after.units).toEqual([]);
    expect(armyOf(after, 1)).toEqual({
      seat: 1,
      offTable: [lost("A"), reserve("B")],
      lostCamps: [{ id: standId("C"), camp: "fortified-camp" }],
    });

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
    expect(tokensOf(store.getState(), "C")).toEqual(GARRISONED);
    expect(garrisonOf(store.getState(), standId("C"))).toEqual(garrison("A", "C"));
  });

  it("[army.lose-camp#not-lost] removes the camp set aside, without lostCamps, and sends A to the reserve", () => {
    const after = valid(okState(applyCommand(garrisonedFortifiedCamp(), takeOff(["C"], "aside"))));

    expect(after.units).toEqual([]);
    expect(armyOf(after, 1)).toEqual({ seat: 1, offTable: [reserve("A"), reserve("B")] });
  });

  it("sends the garrison to the reserve when the camp goes back to reserve", () => {
    const after = valid(okState(applyCommand(garrisonedFortifiedCamp(), takeOff(["C"]))));

    expect(armyOf(after, 1)).toEqual({ seat: 1, offTable: [reserve("A"), reserve("B")] });
  });
});

describe("moving stands that are off the table", () => {
  it("[army.set-place#garrison] garrisons C with A, then puts A back in reserve before B", () => {
    const before = triumph(
      [camp("C", 1, 0)],
      [{ seat: 1, offTable: [reserve("A"), reserve("B")] }],
    );

    const inCamp = valid(okState(applyCommand(before, setPlace(["A"], "garrison", "C"))));
    expect(garrisonOf(inCamp, standId("C"))).toEqual(garrison("A", "C"));
    expect(tokensOf(inCamp, "C")).toEqual(GARRISONED);

    const out = valid(okState(applyCommand(inCamp, setPlace(["A"], "reserve"))));
    expect(reserveOf(out, 1)).toEqual([reserve("A"), reserve("B")]);
    expect(out.units[0]).not.toHaveProperty("tokens");
  });

  it("keeps the camp's other tokens as a garrison comes and goes", () => {
    const pinned = camp("C", 1, 0);
    const before = triumph(
      [{ ...pinned, unit: withToken(pinned.unit, "pinned", 2) }],
      [{ seat: 1, offTable: [reserve("A")] }],
    );

    const inCamp = okState(applyCommand(before, setPlace(["A"], "garrison", "C")));
    expect(tokensOf(inCamp, "C")).toEqual([{ kind: "pinned", count: 2 }, ...GARRISONED]);
    const out = okState(applyCommand(inCamp, setPlace(["A"], "aside")));
    expect(tokensOf(out, "C")).toEqual([{ kind: "pinned", count: 2 }]);
  });

  it("moves a garrison from one camp to another, and both camps' tokens follow", () => {
    const before = triumph(
      [garrisoned(camp("C", 1, -300)), camp("D", 1, 300)],
      [{ seat: 1, offTable: [garrison("A", "C")] }],
    );

    const after = valid(okState(applyCommand(before, setPlace(["A"], "garrison", "D"))));
    expect(armyOf(after, 1)?.offTable).toEqual([garrison("A", "D")]);
    expect(tokensOf(after, "C")).toBeUndefined();
    expect(tokensOf(after, "D")).toEqual(GARRISONED);
  });

  it("sets several stands aside in one step, keeping their places in the list", () => {
    const before = triumph([], [{ seat: 1, offTable: [reserve("A"), reserve("B"), reserve("R")] }]);
    const after = valid(okState(applyCommand(before, setPlace(["R", "A"], "aside"))));

    expect(armyOf(after, 1)?.offTable.map((stand) => [stand.id, stand.place])).toEqual([
      [standId("A"), "aside"],
      [standId("B"), "reserve"],
      [standId("R"), "aside"],
    ]);
  });

  it("[army.set-place#errors] refuses an unknown stand, a repeated one, another's camp and a garrisoned camp", () => {
    const before = triumph(
      [garrisoned(camp("C", 1, -300)), camp("D", 2, 300)],
      [{ seat: 1, offTable: [garrison("A", "C"), reserve("B")] }],
    );

    expect(rejectedCode(before, setPlace(["Z"], "aside"))).toBe("stand-not-found");
    expect(rejectedCode(before, setPlace(["B", "B"], "aside"))).toBe("invalid-stand-list");
    expect(rejectedCode(before, setPlace(["B"], "garrison", "D"))).toBe("camp-not-found");
    expect(rejectedCode(before, setPlace(["B"], "garrison", "C"))).toBe("camp-garrisoned");
  });

  it("refuses no stands, several for one garrison, and a camp that isn't one", () => {
    const before = triumph(
      [camp("C", 1, -300), placed("P", 1, 300, { troop: SPEAR })],
      [{ seat: 1, offTable: [reserve("A"), reserve("B")] }],
    );

    expect(rejectedCode(before, setPlace([], "aside"))).toBe("invalid-stand-list");
    expect(rejectedCode(before, setPlace(["A", "B"], "garrison", "C"))).toBe("invalid-stand-list");
    expect(rejectedCode(before, setPlace(["A"], "garrison", "P"))).toBe("camp-not-found");
    expect(rejectedCode(before, setPlace(["A"], "garrison", "Z"))).toBe("camp-not-found");
  });
});

describe("a garrison without its camp", () => {
  const garrisonedCamp = (...others: Placed[]) =>
    triumph(
      [garrisoned(camp("C", 1, 0)), ...others],
      [{ seat: 1, offTable: [garrison("A", "C"), reserve("B")] }],
    );
  const units = (command: Command["type"], letters: string[]): Command =>
    command === "units.remove"
      ? { type: "units.remove", args: { unitIds: letters.map(unitId) } }
      : { type: "units.set-player", args: { unitIds: letters.map(unitId), player: 2 } };

  it("[army.garrison-follow#removed] sends A to the reserve; one undo brings back the camp, its token and A in it", () => {
    const before = garrisonedCamp();
    const store = createGameStore(before);

    expect(store.dispatch(units("units.remove", ["C"])).ok).toBe(true);
    const after = valid(store.getState());
    expect(reserveOf(after, 1)).toEqual([reserve("A"), reserve("B")]);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
  });

  it("[army.garrison-follow#given] sends A to the reserve and takes the token off the camp given away", () => {
    const after = valid(okState(applyCommand(garrisonedCamp(), units("units.set-player", ["C"]))));

    expect(reserveOf(after, 1)).toEqual([reserve("A"), reserve("B")]);
    expect(after.units[0]?.player).toBe(2);
    expect(after.units[0]).not.toHaveProperty("tokens");
  });

  it("leaves the garrison and its token when the camp stays with its player", () => {
    const before = garrisonedCamp();
    const command: Command = {
      type: "units.set-player",
      args: { unitIds: [unitId("C")], player: 1 },
    };
    const after = valid(okState(applyCommand(before, command)));

    expect(garrisonOf(after, standId("C"))).toEqual(garrison("A", "C"));
    expect(tokensOf(after, "C")).toEqual(GARRISONED);
  });

  it("sends A to the reserve when the camp stand is removed", () => {
    const command: Command = { type: "stands.remove", args: { standIds: [standId("C")] } };
    const after = valid(okState(applyCommand(garrisonedCamp(), command)));

    expect(reserveOf(after, 1)).toEqual([reserve("A"), reserve("B")]);
  });

  it("sends A to the reserve when the camp is taken off the table, tokens and all", () => {
    const after = valid(okState(applyCommand(garrisonedCamp(), takeOff(["C"], "aside"))));

    expect(after.units).toEqual([]);
    expect(armyOf(after, 1)?.offTable).toEqual([reserve("A"), reserve("B")]);
  });

  it("leaves a valid state when the camp's player imports a list", () => {
    const after = valid(okState(applyCommand(garrisonedCamp(), importFor(1, "X"))));

    expect(after.armies).toEqual([{ seat: 1, list: KISH, offTable: [reserve("X")] }]);
  });

  it("leaves the other player's garrison when one player's camp goes", () => {
    const before = triumph(
      [garrisoned(camp("C", 1, -300)), garrisoned(camp("D", 2, 300))],
      [
        { seat: 1, offTable: [garrison("A", "C")] },
        { seat: 2, offTable: [garrison("B", "D")] },
      ],
    );
    const after = valid(okState(applyCommand(before, units("units.remove", ["C"]))));

    expect(garrisonOf(after, standId("D"))).toEqual(garrison("B", "D"));
    expect(reserveOf(after, 1)).toEqual([reserve("A")]);
  });
});

describe("dropping stands from an army", () => {
  it("[army.discard#one] leaves only B, then refuses A again", () => {
    const before = triumph([], [{ seat: 1, offTable: [reserve("A"), reserve("B")] }]);

    const after = valid(okState(applyCommand(before, discard("A"))));
    expect(armyOf(after, 1)?.offTable).toEqual([reserve("B")]);
    expect(rejectedCode(after, discard("A"))).toBe("stand-not-found");
  });

  it("takes the garrison's token off its camp and keeps the camp's other tokens", () => {
    const pinned = garrisoned(camp("C", 1, 0));
    const before = triumph(
      [{ ...pinned, unit: withToken(pinned.unit, "pinned", 1) }],
      [{ seat: 1, offTable: [garrison("A", "C")] }],
    );
    const after = valid(okState(applyCommand(before, discard("A"))));

    expect(after).not.toHaveProperty("armies");
    expect(tokensOf(after, "C")).toEqual([{ kind: "pinned", count: 1 }]);
  });

  it("keeps an army with a list when its last stand goes", () => {
    const before = triumph([], [{ seat: 1, list: KISH, offTable: [reserve("A")] }]);
    const after = valid(okState(applyCommand(before, discard("A"))));

    expect(after.armies).toEqual([{ seat: 1, list: KISH, offTable: [] }]);
  });

  it("[army.discard#camp] leaves no armies field; one undo brings back the lost camp", () => {
    const before = triumph(
      [],
      [{ seat: 1, offTable: [], lostCamps: [{ id: standId("C"), camp: "camp" }] }],
    );
    const store = createGameStore(before);

    expect(store.dispatch(discard("C")).ok).toBe(true);
    expect(valid(store.getState())).not.toHaveProperty("armies");

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
  });

  it("drops an off-table stand and a lost camp in one command", () => {
    const before = triumph(
      [],
      [
        {
          seat: 1,
          list: KISH,
          offTable: [lost("A"), reserve("B")],
          lostCamps: [
            { id: standId("C"), camp: "camp" },
            { id: standId("D"), camp: "fortified-camp" },
          ],
        },
      ],
    );
    const after = valid(okState(applyCommand(before, discard("D", "A"))));

    expect(armyOf(after, 1)).toEqual({
      seat: 1,
      list: KISH,
      offTable: [reserve("B")],
      lostCamps: [{ id: standId("C"), camp: "camp" }],
    });
  });

  it("refuses an empty list and a repeated ID", () => {
    const before = triumph([], [{ seat: 1, offTable: [reserve("A")] }]);

    expect(rejectedCode(before, discard())).toBe("invalid-stand-list");
    expect(rejectedCode(before, discard("A", "A"))).toBe("invalid-stand-list");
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

describe("lost camps through the commands", () => {
  const lostCamp = { id: standId("L"), camp: "fortified-camp" } as const;

  it("[army.lost-camps#stays] refuses to put a lost camp in the reserve", () => {
    const before = triumph([], [{ seat: 1, offTable: [], lostCamps: [lostCamp] }]);

    expect(rejectedCode(before, setPlace(["L"], "reserve"))).toBe("stand-not-found");
    expect(rejectedCode(before, place(placed("L", 1, 0, { troop: SPEAR })))).toBe("not-in-reserve");
  });

  it("keeps the lost camps through the army commands on the same army", () => {
    const before = triumph(
      [],
      [{ seat: 1, list: KISH, offTable: [reserve("A")], lostCamps: [lostCamp] }],
    );
    const commands: Command[] = [
      importFor(2, "K"),
      place(placed("A", 1, 0, { troop: SPEAR })),
      { type: "stand.set-general", args: { standId: standId("A"), general: true } },
      takeOff(["A"], "aside"),
      { type: "unit.add", args: camp("C", 1, 300) },
      setPlace(["A"], "garrison", "C"),
      { type: "units.remove", args: { unitIds: [unitId("C")] } },
      discard("A"),
    ];
    const after = commands.reduce(
      (state, command) => valid(okState(applyCommand(state, command))),
      before,
    );

    expect(armyOf(after, 1)).toEqual({ seat: 1, list: KISH, offTable: [], lostCamps: [lostCamp] });
  });

  it("drops the lost camps when the player imports a list, and frees their IDs", () => {
    const before = triumph([], [{ seat: 1, offTable: [], lostCamps: [lostCamp] }]);
    const after = valid(okState(applyCommand(before, importFor(1, "L"))));

    expect(after.armies).toEqual([{ seat: 1, list: KISH, offTable: [reserve("L")] }]);
  });

  it("refuses to drop Player 2, whose army has only a lost camp", () => {
    const before = triumph([], [{ seat: 2, offTable: [], lostCamps: [lostCamp] }]);
    const command: Command = {
      type: "players.set",
      args: { players: [{ seat: 1, name: "Ann", colour: "red" }] },
    };

    expect(rejectedCode(before, command)).toBe("player-has-units");
  });
});

describe("the army commands as JSON", () => {
  it.each([
    '{"type":"army.import","args":{"seat":2,"list":{"name":"Kish at dawn","cards":["FC"]},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","troop":{"type":"spear"}}]}}',
    '{"type":"army.place","args":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spear","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA"]},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"rect","width":40,"depth":15},"position":{"x":0,"y":0},"facing":0,"troop":{"type":"spear"}}]}]}}',
    '{"type":"army.take-off","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"place":"aside"}}',
    '{"type":"army.set-place","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"],"place":"garrison","camp":"CCCCCCCCCCCCCCCCCCCCC"}}',
    '{"type":"army.discard","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"]}}',
  ])("[army.commands#json] decodes and encodes back %s", (text) => {
    expect(roundTrip(text)).toBe(text);
  });

  it("[army.commands#lost] decodes and encodes back a take-off as lost", () => {
    const text =
      '{"type":"army.take-off","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"place":"lost"}}';

    expect(roundTrip(text)).toBe(text);
  });

  it("[army.commands#invalid] rejects take-off to a garrison at args.place, and a garrison without a camp at args.camp", () => {
    const takeOffText =
      '{"type":"army.take-off","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"place":"garrison"}}';
    const setPlaceText =
      '{"type":"army.set-place","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"],"place":"garrison"}}';

    expect(commandErrorOf(takeOffText)).toEqual({ code: "invalid-shape", path: "args.place" });
    expect(commandErrorOf(setPlaceText)).toEqual({ code: "invalid-shape", path: "args.camp" });
  });

  it("rejects a camp for a stand that isn't a garrison, at args.camp", () => {
    const text =
      '{"type":"army.set-place","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"],"place":"reserve","camp":"CCCCCCCCCCCCCCCCCCCCC"}}';

    expect(commandErrorOf(text)).toEqual({ code: "invalid-shape", path: "args.camp" });
  });
});

describe("the army commands in a game file", () => {
  const commands: Command[] = [
    importFor(1, "A", "B"),
    place(placed("A", 1, 0, { troop: SPEAR })),
    { type: "unit.add", args: camp("C", 1, 300) },
    setPlace(["B"], "garrison", "C"),
    takeOff(["A"], "aside"),
    discard("B"),
    importFor(2, "K", "L"),
    place(placed("K", 2, -300, { troop: SPEAR })),
    { type: "unit.add", args: camp("D", 2, -600, "fortified-camp") },
    setPlace(["L"], "garrison", "D"),
    takeOff(["D", "K"], "lost"),
    discard("D", "L"),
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
