import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import { type GameState, GameStateSchema, idsInUse } from "#/model/game-state.ts";
import {
  type Army,
  type ArmyList,
  armyOf,
  BATTLE_CARDS,
  type BattleCardCode,
  campKindOf,
  garrisonOf,
  halfPointsOf,
  reserveOf,
  withArmy,
} from "#/triumph/army.ts";
import { TROOP_COSTS, TROOP_TYPE_IDS } from "#/triumph/troop.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  unitOf,
} from "#test/fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const ARMIES =
  ',"armies":[{"seat":1,"list":{"name":"Kish at dawn","cards":["FC","SS"]},"offTable":[{"id":"AAAAAAAAAAAAAAAAAAAAA","place":"reserve","troop":{"type":"chariots","general":true}}]},{"seat":2,"list":{"name":"Late","cards":[]},"offTable":[]}],"game":"triumph"';
const ARMIES_JSON = DEFAULT_GAME_JSON.replace('"rolls":[]', `"rolls":[]${ARMIES}`);
const GARRISON_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"CCCCCCCCCCCCCCCCCCCCC","base":{"shape":"rect","width":80,"depth":40},"position":{"x":0,"y":0},"facing":0,"camp":"camp"}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Camp","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["CCCCCCCCCCCCCCCCCCCCC"]}],"rolls":[],"armies":[{"seat":1,"offTable":[{"id":"AAAAAAAAAAAAAAAAAAAAA","place":"garrison","camp":"CCCCCCCCCCCCCCCCCCCCC","troop":{"type":"spear"}}]}],"game":"triumph"}';
const LOST_CAMPS_JSON = DEFAULT_GAME_JSON.replace(
  '"rolls":[]',
  '"rolls":[],"armies":[{"seat":2,"offTable":[],"lostCamps":[{"id":"CCCCCCCCCCCCCCCCCCCCC","camp":"fortified-camp"}]}],"game":"triumph"',
);
const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const SQUARE = { shape: "rect", width: 25, depth: 25 } as const;

function decoded(text: string): GameState {
  const result = decodeJson(GameStateSchema, text);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
}

function errorOf(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : result.error;
}

function typesCosting(cost: number): string[] {
  return TROOP_TYPE_IDS.filter((type) => TROOP_COSTS[type] === cost).sort();
}

const reserve = (id: string): Army["offTable"][number] => ({
  id,
  place: "reserve",
  troop: { type: "spear" },
});

describe("what a stand is worth", () => {
  it("[army.points#costs] gives every type its cost", () => {
    expect(typesCosting(2)).toEqual(["bow-levy", "horde", "rabble"]);
    expect(typesCosting(3)).toEqual([
      "artillery",
      "bad-horse",
      "battle-taxi",
      "heavy-foot",
      "light-foot",
      "light-spear",
      "pike",
      "skirmishers",
      "war-wagons",
      "warband",
      "warriors",
    ]);
    expect(typesCosting(4)).toEqual([
      "archers",
      "cataphracts",
      "chariots",
      "elephants",
      "elite-cavalry",
      "elite-foot",
      "horse-bow",
      "javelin-cavalry",
      "knights",
      "pavisiers",
      "raiders",
      "spear",
    ]);
  });

  it("is the type's cost in half points, or the stand's own halfPoints", () => {
    expect(halfPointsOf({ type: "knights" })).toBe(8);
    expect(halfPointsOf({ type: "knights", halfPoints: 7 })).toBe(7);
    expect(halfPointsOf({ type: "horde" })).toBe(4);
  });
});

describe("the battle cards", () => {
  it("[army.cards#list] lists the 27 cards with their codes and names in order", () => {
    expect(BATTLE_CARDS.map(({ code, name }) => `${code} ${name}`)).toEqual([
      "AC Armored Camelry",
      "AM Ambush",
      "CC Charging Camelry",
      "CF Camel Protected Infantry",
      "CH Chained Together",
      "CT Charge Through",
      "DC Deceptive Deployment",
      "DD Deployment Dismounting",
      "ES Elephant Screen",
      "ET Screenable",
      "FC Fortified Camp",
      "HD Hoplite Deep Formation",
      "HL Hold the Line",
      "LC Light Camelry",
      "MD Mid-Battle Dismounting",
      "MI Mobile Infantry",
      "NC No Camp",
      "PD Prepared Defenses",
      "PL Plaustrella",
      "PT Pack Train and Herds",
      "SB Supporting Bowmen",
      "SC Scythed Chariots and Stampedes",
      "SF Sword-Fighting Cavalry",
      "SP Supportable",
      "SS Shower Shooting",
      "SV Separated Valets",
      "SW Standard Wagon",
    ]);
  });
});

describe("the armies in the game state", () => {
  it("[army.state#json] decodes and encodes back the armies after rolls", () => {
    expect(encodeJson(GameStateSchema, decoded(ARMIES_JSON))).toBe(ARMIES_JSON);
  });

  it.each([
    ['{"seat":2,', '{"seat":1,', "armies.1.seat"],
    ['{"seat":2,', '{"seat":3,', "armies.1.seat"],
    ['"cards":["FC","SS"]', '"cards":["SS","FC"]', "armies.0.list.cards"],
    ['"name":"Kish at dawn"', '"name":" Kish"', "armies.0.list.name"],
    ['"list":{"name":"Late","cards":[]},', "", "armies.1"],
  ])("[army.state#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    const error = errorOf(ARMIES_JSON.replace(from, to));

    expect(error?.code).toBe("invalid-shape");
    expect(error?.path.startsWith(path)).toBe(true);
  });

  it("rejects an empty list of armies, and a name over 80 characters", () => {
    const empty = DEFAULT_GAME_JSON.replace('"rolls":[]', '"rolls":[],"armies":[]');
    const long = ARMIES_JSON.replace("Kish at dawn", "K".repeat(81));

    expect(errorOf(empty)?.path).toBe("armies");
    expect(errorOf(long)?.path).toBe("armies.0.list.name");
  });
});

describe("stands off the table", () => {
  it("[army.off-table#garrison] decodes and encodes back a garrison of the camp", () => {
    expect(encodeJson(GameStateSchema, decoded(GARRISON_JSON))).toBe(GARRISON_JSON);
  });

  it.each([
    [`"id":"${A}"`, `"id":"${C}"`, "armies.0.offTable.0.id"],
    ['"place":"garrison"', '"place":"lunch"', "armies.0.offTable.0.place"],
    ['"place":"garrison"', '"place":"reserve"', "armies.0.offTable.0.camp"],
    [`"camp":"${C}"`, `"camp":"${B}"`, "armies.0.offTable.0.camp"],
    ['"armies":[{"seat":1', '"armies":[{"seat":2', "armies.0.offTable.0.camp"],
  ])("[army.off-table#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    expect(errorOf(GARRISON_JSON.replace(from, to))).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });

  it("rejects a garrison without a camp, a second garrison of a camp, and a camp that isn't one", () => {
    const garrison = `{"id":"${A}","place":"garrison","camp":"${C}","troop":{"type":"spear"}}`;
    const second = garrison.replace(A, B);
    const noCamp = GARRISON_JSON.replace(`,"camp":"${C}","troop"`, ',"troop"');
    const twice = GARRISON_JSON.replace(garrison, `${garrison},${second}`);
    const plainStand = GARRISON_JSON.replace(',"camp":"camp"}', "}");

    expect(errorOf(noCamp)?.path).toBe("armies.0.offTable.0.camp");
    expect(errorOf(twice)?.path).toBe("armies.0.offTable.1.camp");
    expect(errorOf(plainStand)?.path).toBe("armies.0.offTable.0.camp");
  });

  it("[army.off-table#lost] decodes and encodes back a lost stand, which has no camp", () => {
    const lost = ARMIES_JSON.replace('"place":"reserve"', '"place":"lost"');
    const withCamp = lost.replace('"place":"lost"', `"place":"lost","camp":"${C}"`);

    expect(encodeJson(GameStateSchema, decoded(lost))).toBe(lost);
    expect(errorOf(withCamp)).toEqual({
      code: "invalid-shape",
      path: "armies.0.offTable.0.camp",
      message: expect.stringMatching(/./),
    });
  });

  it("counts the off-table stands' IDs as in use", () => {
    expect(idsInUse(decoded(ARMIES_JSON)).has(A)).toBe(true);
  });

  it("makes unit.add, table.paste, terrain.add and loose.add refuse an off-table stand's ID", () => {
    const s0 = decoded(ARMIES_JSON);
    const unit = {
      unit: unitOf(B, [A], LONE_SKIRMISH, "Spear"),
      stands: [standAt(A, SQUARE, 300)],
    };
    const token = { id: A, kind: "blast", position: { x: 300, y: 0 } } as const;
    const piece = {
      id: A,
      kind: "house",
      position: { x: 300, y: 0 },
      facing: 0,
      size: { type: "model" },
    } as const;
    const commands: Command[] = [
      { type: "unit.add", args: unit },
      { type: "table.paste", args: { units: [unit], terrain: [], looseTokens: [] } },
      { type: "terrain.add", args: { piece } },
      { type: "loose.add", args: { token } },
    ];

    expect(commands.map((command) => rejectedCode(s0, command))).toEqual([
      "duplicate-id",
      "duplicate-id",
      "duplicate-id",
      "duplicate-id",
    ]);
  });
});

describe("lost camps", () => {
  it("[army.lost-camps#json] decodes and encodes back an army with only a lost camp", () => {
    expect(encodeJson(GameStateSchema, decoded(LOST_CAMPS_JSON))).toBe(LOST_CAMPS_JSON);
  });

  it.each([
    [`"lostCamps":[{"id":"${C}","camp":"fortified-camp"}]`, '"lostCamps":[]', "armies.0.lostCamps"],
    ['"camp":"fortified-camp"', '"camp":"castle"', "armies.0.lostCamps.0.camp"],
    [`{"id":"${C}"`, '{"id":"V1StGXR8_Z5jdHi6B-myT"', "armies.0.lostCamps.0.id"],
  ])("[army.lost-camps#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    expect(errorOf(LOST_CAMPS_JSON.replace(from, to))).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });

  it("rejects a lost camp with another field, and an ID used twice by lost camps", () => {
    const lostCamp = `{"id":"${C}","camp":"fortified-camp"}`;
    const extra = LOST_CAMPS_JSON.replace(lostCamp, lostCamp.replace("}", ',"size":1}'));
    const twice = LOST_CAMPS_JSON.replace(lostCamp, `${lostCamp},${lostCamp}`);

    expect(errorOf(extra)?.path).toBe("armies.0.lostCamps.0.size");
    expect(errorOf(twice)?.path).toBe("armies.0.lostCamps.1.id");
  });

  it("counts the lost camps' IDs as in use", () => {
    expect(idsInUse(decoded(LOST_CAMPS_JSON)).has(C)).toBe(true);
  });

  it("makes unit.add, table.paste, terrain.add and loose.add refuse a lost camp's ID", () => {
    const s0 = decoded(LOST_CAMPS_JSON);
    const unit = {
      unit: unitOf(B, [C], LONE_SKIRMISH, "Spear"),
      stands: [standAt(C, SQUARE, 300)],
    };
    const token = { id: C, kind: "blast", position: { x: 300, y: 0 } } as const;
    const piece = {
      id: C,
      kind: "house",
      position: { x: 300, y: 0 },
      facing: 0,
      size: { type: "model" },
    } as const;
    const commands: Command[] = [
      { type: "unit.add", args: unit },
      { type: "table.paste", args: { units: [unit], terrain: [], looseTokens: [] } },
      { type: "terrain.add", args: { piece } },
      { type: "loose.add", args: { token } },
    ];

    expect(commands.map((command) => rejectedCode(s0, command))).toEqual([
      "duplicate-id",
      "duplicate-id",
      "duplicate-id",
      "duplicate-id",
    ]);
  });
});

describe("the army helpers", () => {
  const listed: Army = { seat: 2, list: { name: "Late", cards: [] }, offTable: [] };

  it("finds a seat's army, its reserve, and a camp's garrison", () => {
    const armies = decoded(ARMIES_JSON);
    const garrisoned = decoded(GARRISON_JSON);

    expect(armyOf(armies, 2)?.list?.name).toBe("Late");
    expect(armyOf(armies, 3)).toBeUndefined();
    expect(reserveOf(armies, 1).map(({ id }) => id)).toEqual([A]);
    expect(reserveOf(garrisoned, 1)).toEqual([]);
    expect(garrisonOf(garrisoned, C)?.id).toBe(A);
    expect(garrisonOf(armies, C)).toBeUndefined();
  });

  it("puts an army in its seat's place, in ascending order of seats", () => {
    const s0 = withArmy(newGame(), listed);
    const s1 = withArmy(s0, { seat: 1, offTable: [reserve(A)] });
    const s2 = withArmy(s1, { ...listed, offTable: [reserve(B)] });

    expect(s1.armies?.map(({ seat }) => seat)).toEqual([1, 2]);
    expect(s2.armies?.[1]?.offTable).toEqual([reserve(B)]);
    expect(encodeJson(GameStateSchema, s2)).toContain('"rolls":[],"armies":[{"seat":1');
  });

  it("never leaves an army with neither a list nor stands, nor an empty list of armies", () => {
    const s0 = withArmy(newGame(), { seat: 1, offTable: [reserve(A)] });
    const s1 = withArmy(withArmy(s0, listed), { seat: 1, offTable: [] });
    const s2 = withArmy(s0, { seat: 1, offTable: [] });

    expect(s1.armies).toEqual([listed]);
    expect(s2).not.toHaveProperty("armies");
    expect(s2).toEqual(newGame());
    expect(withArmy(newGame(), { seat: 1, offTable: [] })).toEqual(newGame());
    expect(withArmy(newGame(), listed).armies).toEqual([listed]);
  });

  it("keeps an army with only lost camps, and leaves out an empty lostCamps", () => {
    const lostCamp = { id: C, camp: "camp" } as const;
    const s0 = withArmy(newGame(), { seat: 1, offTable: [], lostCamps: [lostCamp] });
    const s1 = withArmy(s0, { seat: 1, offTable: [reserve(A)], lostCamps: [] });
    const s2 = withArmy(s0, { seat: 1, offTable: [], lostCamps: [] });

    expect(s0.armies).toEqual([{ seat: 1, offTable: [], lostCamps: [lostCamp] }]);
    expect(s1.armies).toEqual([{ seat: 1, offTable: [reserve(A)] }]);
    expect(s1.armies?.[0]).not.toHaveProperty("lostCamps");
    expect(s2).toEqual(newGame());
  });
});

describe("the armies through the commands", () => {
  it("encodes a state without armies as before", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
  });

  it("keeps the armies, in their place, through the existing commands", () => {
    const commands: Command[] = [
      { type: "stand.move", args: { standId: NEW_GAME_STAND_ID, to: { x: 100, y: 0 } } },
      { type: "unit.rename", args: { unitId: NEW_GAME_UNIT_ID, name: "Spear" } },
      { type: "units.set-player", args: { unitIds: [NEW_GAME_UNIT_ID], player: 2 } },
      { type: "table.set-mat", args: { mat: "snow" } },
      {
        type: "loose.add",
        args: { token: { id: B, kind: "blast", position: { x: 300, y: 0 } } },
      },
      {
        type: "players.set",
        args: {
          players: [
            { seat: 1, name: "Ann", colour: "red" },
            { seat: 2, name: "Bob", colour: "blue" },
          ],
        },
      },
      { type: "units.remove", args: { unitIds: [NEW_GAME_UNIT_ID] } },
    ];
    const s0 = decoded(ARMIES_JSON);
    const end = commands.reduce((state, command) => okState(applyCommand(state, command)), s0);

    expect(end.armies).toEqual(s0.armies);
    expect(encodeJson(GameStateSchema, end)).toMatch(
      /"rolls":\[.*\],"armies":\[.*\],"game":"triumph"\}$/,
    );
  });
});

describe("the camp a list has", () => {
  it("[army.camp-kind#cards] FC and PT give a fortified camp, PT pack donkeys, SW and none a camp", () => {
    const list = (cards: BattleCardCode[]): ArmyList => ({ name: "List", cards });
    expect(
      [list(["FC", "PT"]), list(["PT"]), list(["SW"]), list([]), null].map(campKindOf),
    ).toEqual(["fortified-camp", "pack-donkeys", "camp", "camp", "camp"]);
  });
});
