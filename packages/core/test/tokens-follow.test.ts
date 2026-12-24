import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { type Command, CommandSchema, type CommandType } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import { withPlayer } from "#/model/players.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import { withToken, withWounds } from "#/model/tokens.ts";
import { CAMP_KIND_IDS } from "#/triumph/camp.ts";
import { TROOP_TYPE_IDS, type Troop } from "#/triumph/troop.ts";
import {
  LONE_SKIRMISH,
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  unitOf,
} from "./fixtures.ts";

const [S1 = "", S2 = ""] = REGIMENT_STAND_IDS;
const B = "BBBBBBBBBBBBBBBBBBBBB";
const LONER = "LonerXXXXXXXXXXXXXXXX";
const NEW_UNIT = "NewUnitXXXXXXXXXXXXXX";
const NEW_STAND = "NewStandXXXXXXXXXXXXX";
const WOOD = "WoodXXXXXXXXXXXXXXXXX";
const LOOSE = "LooseXXXXXXXXXXXXXXXX";
const RESERVED = "ReservedXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };

function wood(id: string): TerrainPiece {
  return {
    id,
    kind: "wood",
    position: { x: -600, y: 400 },
    facing: 0,
    size: { type: "area", outline: "oval", width: 254, depth: 203 },
  };
}

/** A different troop for each stand, every other one a general. */
function troopFor(index: number): Troop {
  const type = TROOP_TYPE_IDS[index] ?? "knights";
  return index % 2 === 0 ? { type, general: true } : { type };
}

/** Every third stand a camp, each of a different kind; the others a troop. */
function troopOrCampFor(index: number): Pick<Stand, "troop" | "camp"> {
  const camp = CAMP_KIND_IDS[Math.floor(index / 3)];
  return index % 3 === 2 && camp !== undefined ? { camp } : { troop: troopFor(index) };
}

/**
 * The regiment of `state.close-order#layout`, a lone stand `B` at (300, 0), a wood, a roll and a
 * loose token, with tokens on every unit, units of both players, wounds on every stand and a troop or a camp on each, each different.
 */
function markedGame(): GameState {
  const regiment = regimentOfSeven();
  const stands = [...regiment.stands, standAt(B, SQUARE, 300)];
  const units = [...regiment.units, unitOf(LONER, [B])];
  return {
    ...regiment,
    terrain: [wood(WOOD)],
    stands: stands.map((stand, i) => ({ ...withWounds(stand, i + 1), ...troopOrCampFor(i) })),
    units: units.map((unit, i) =>
      withPlayer(withToken(withToken(unit, "pinned", i + 1), "objective", 1), 2 - (i % 2)),
    ),
    rolls: [{ dice: [{ kind: "d6", face: 1 }], target: 4, reroll: null }],
    looseTokens: [{ id: LOOSE, kind: "objective", position: { x: 0, y: -300 }, number: 1 }],
    armies: [{ seat: 1, offTable: [{ id: RESERVED, place: "reserve", troop: { type: "spear" } }] }],
  };
}

const COMMANDS: Command[] = [
  { type: "stand.move", args: { standId: B, to: { x: 400, y: 100 } } },
  { type: "stand.rotate", args: { standId: B, facing: 900 } },
  { type: "stands.move", args: { standIds: [B], by: { x: 0, y: 100 } } },
  { type: "stands.remove", args: { standIds: [S2] } },
  { type: "stands.remove", args: { standIds: [B] } },
  {
    type: "unit.add",
    args: {
      unit: unitOf(NEW_UNIT, [NEW_STAND]),
      stands: [standAt(NEW_STAND, SQUARE, 600)],
    },
  },
  { type: "units.remove", args: { unitIds: [LONER] } },
  { type: "unit.rename", args: { unitId: REGIMENT_UNIT_ID, name: "Renamed" } },
  {
    type: "unit.ungroup",
    args: { unitId: LONER, units: [{ id: NEW_UNIT, name: "Loner 1" }] },
  },
  { type: "units.move", args: { unitIds: [REGIMENT_UNIT_ID, LONER], by: { x: 0, y: 100 } } },
  { type: "unit.rotate", args: { unitId: REGIMENT_UNIT_ID, facing: 900 } },
  { type: "units.wheel", args: { unitIds: [REGIMENT_UNIT_ID], pivot: "right", turn: 450 } },
  { type: "units.turn", args: { unitIds: [REGIMENT_UNIT_ID], turn: 450 } },
  {
    type: "unit.group",
    args: { unit: { id: NEW_UNIT, name: "Group", formation: LONE_SKIRMISH, standIds: [S1] } },
  },
  {
    type: "unit.formation",
    args: { unitId: REGIMENT_UNIT_ID, formation: { type: "close-order", files: 2 } },
  },
  {
    type: "unit.formation",
    args: { unitId: REGIMENT_UNIT_ID, formation: LONE_SKIRMISH, stagger: 3 },
  },
  {
    type: "unit.reform",
    args: { unitId: REGIMENT_UNIT_ID, formation: { type: "close-order", files: 2 }, face: "left" },
  },
  { type: "unit.swap", args: { unitId: REGIMENT_UNIT_ID, a: S1, b: S2 } },
  { type: "dice.roll", args: { dice: [{ kind: "d6", face: 3 }], target: 4, seed: 1 } },
  { type: "dice.reroll", args: { which: "failed", faces: [5], seed: 2 } },
  { type: "table.set-mat", args: { mat: "grass" } },
  { type: "table.setup", args: { width: 1829, depth: 1219 } },
  {
    type: "table.paste",
    args: { units: [], terrain: [wood(NEW_UNIT)], looseTokens: [] },
  },
  { type: "terrain.add", args: { piece: wood(NEW_UNIT) } },
  { type: "terrain.move", args: { terrainIds: [WOOD], by: { x: 10, y: 0 } } },
  { type: "terrain.rotate", args: { terrainId: WOOD, facing: 900 } },
  {
    type: "terrain.resize",
    args: { terrainId: WOOD, size: { type: "area", outline: "oval", width: 300, depth: 200 } },
  },
  { type: "terrain.remove", args: { terrainIds: [WOOD] } },
  { type: "terrain.set", args: { pieces: [wood(WOOD)] } },
  { type: "unit.set-token", args: { unitId: LONER, kind: "activated", count: 3 } },
  { type: "stand.set-wounds", args: { standId: B, wounds: 0 } },
  { type: "tokens.clear", args: { kind: "fleeing" } },
  { type: "loose.add", args: { token: { id: NEW_UNIT, kind: "blast", position: { x: 0, y: 0 } } } },
  { type: "loose.move", args: { tokenIds: [LOOSE], by: { x: 10, y: 0 } } },
  { type: "loose.set-number", args: { tokenId: LOOSE, number: 2 } },
  { type: "loose.remove", args: { tokenIds: [LOOSE] } },
  { type: "stand.set-general", args: { standId: B, general: false } },
  {
    type: "players.set",
    args: {
      players: [
        { seat: 2, name: "Ann", colour: "green" },
        { seat: 1, name: "Bo", colour: "blue" },
      ],
    },
  },
  { type: "units.set-player", args: { unitIds: [LONER], player: 1 } },
  {
    type: "battle.set",
    args: { battle: { advantage: "a", flankMarches: [], lateCamps: [], step: "first-camp" } },
  },
  {
    type: "army.import",
    args: {
      seat: 1,
      list: { name: "Kish at dawn", cards: [] },
      stands: [{ id: NEW_STAND, troop: { type: "spear" } }],
    },
  },
  {
    type: "army.place",
    args: {
      units: [
        {
          unit: { ...unitOf(NEW_UNIT, [RESERVED]), player: 1 },
          stands: [{ ...standAt(RESERVED, SQUARE, 600), troop: { type: "spear" } }],
        },
      ],
    },
  },
  { type: "army.take-off", args: { unitIds: [LONER], place: "aside" } },
  { type: "army.set-place", args: { standIds: [RESERVED], place: "aside" } },
  { type: "army.discard", args: { standIds: [RESERVED] } },
];

/** The unit or stand a command sets the tokens, wounds or general of, left out of the comparison. */
function target(command: Command): string | undefined {
  switch (command.type) {
    case "unit.set-token":
      return command.args.unitId;
    case "stand.set-wounds":
    case "stand.set-general":
      return command.args.standId;
    default:
      return undefined;
  }
}

function tokensById(state: GameState) {
  return new Map(state.units.map(({ id, tokens }) => [id, tokens]));
}

function playersById(state: GameState) {
  return new Map(state.units.map(({ id, player }) => [id, player]));
}

function woundsById(state: GameState) {
  return new Map(state.stands.map(({ id, wounds }) => [id, wounds]));
}

function troopsById(state: GameState) {
  return new Map(state.stands.map(({ id, troop }) => [id, troop]));
}

function campsById(state: GameState) {
  return new Map(state.stands.map(({ id, camp }) => [id, camp]));
}

/** The entries of `after` whose key is also in `before`, beside `before`'s values for them. */
function survivors<T>(before: Map<string, T>, after: Map<string, T>, skip?: string) {
  const kept = [...after.keys()].filter((id) => before.has(id) && id !== skip);
  return {
    after: kept.map((id) => [id, after.get(id)]),
    before: kept.map((id) => [id, before.get(id)]),
  };
}

describe("tokens, players, wounds, troops and camps through every command", () => {
  it("covers every command type", () => {
    const types = CommandSchema.options.map((option) => option.shape.type.value);

    expect(new Set(COMMANDS.map(({ type }) => type))).toEqual(new Set<CommandType>(types));
  });

  it.each(COMMANDS.map((command) => [command.type, command] as const))(
    "%s keeps the surviving units' tokens and players and stands' wounds, troops and camps",
    (_type, command) => {
      const s0 = markedGame();

      const s1 = okState(applyCommand(s0, command));

      const units = survivors(tokensById(s0), tokensById(s1), target(command));
      const stands = survivors(woundsById(s0), woundsById(s1), target(command));
      const troops = survivors(troopsById(s0), troopsById(s1), target(command));
      expect(units.after).toEqual(units.before);
      const players = survivors(playersById(s0), playersById(s1));
      expect(players.after).toEqual(players.before);
      expect(players.after.some(([, player]) => player === 2)).toBe(true);
      expect(stands.after).toEqual(stands.before);
      const camps = survivors(campsById(s0), campsById(s1));
      expect(troops.after).toEqual(troops.before);
      expect(camps.after).toEqual(camps.before);
      expect(camps.after.some(([, camp]) => camp !== undefined)).toBe(true);
      expect(stands.after.length).toBeGreaterThan(0);
    },
  );
});
