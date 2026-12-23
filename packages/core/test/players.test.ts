import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import {
  DEFAULT_PLAYERS,
  PLAYER_COLOURS,
  type Player,
  PlayersSchema,
  playerOfUnit,
  playersOf,
  withPlayer,
  withPlayers,
} from "#/model/players.ts";
import { createEmptyGame } from "#/new-game.ts";
import { NEW_GAME_UNIT_ID, newGame, okState, standAt, tableWithUnits, unitOf } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const STAND_IDS = '"standIds":["V1StGXR8_Z5jdHi6B-myT"]';
const THREE_PLAYERS =
  '[{"seat":2,"name":"Ann","colour":"green"},{"seat":1,"name":"Bo","colour":"red"},{"seat":8,"name":"Cy","colour":"grey"}]';
const DEFAULT_PLAYERS_JSON =
  '[{"seat":1,"name":"Player 1","colour":"red"},{"seat":2,"name":"Player 2","colour":"blue"}]';
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const ONE = "OneXXXXXXXXXXXXXXXXXX";
const TWO = "TwoXXXXXXXXXXXXXXXXXX";
const SPEARMEN = "SpearmenXXXXXXXXXXXXX";

/** `text` with `from` replaced by `to`; fails the test if `from` is not in it. */
function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) {
    throw new Error(`${from} is not in ${text}`);
  }
  return text.replace(from, to);
}

/** The default-game JSON with `,"players":<players>` added after `rolls`. */
function withPlayersJson(players: string, text = DEFAULT_GAME_JSON): string {
  return replaced(text, '"rolls":[]', `"rolls":[],"players":${players}`);
}

/** The default-game JSON with `fields` added after the unit's `standIds`. */
function withUnitFields(fields: string, text = DEFAULT_GAME_JSON): string {
  return replaced(text, STAND_IDS, `${STAND_IDS}${fields}`);
}

function newTriumphGame(): GameState {
  return createEmptyGame({ game: "triumph", table: { width: 1829, depth: 1219, mat: "grass" } });
}

function decoded(text: string): GameState {
  const result = decodeJson(GameStateSchema, text);
  if (!result.ok) {
    throw new Error(`${result.error.path}: ${result.error.message}`);
  }
  return result.value;
}

function decodeError(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : { code: result.error.code, path: result.error.path };
}

function roundTrip(text: string): string {
  return encodeJson(GameStateSchema, decoded(text));
}

function unitPlayerName(state: GameState, index = 0): string | undefined {
  const unit = state.units[index];
  return unit === undefined ? undefined : playerOfUnit(state, unit)?.name;
}

describe("player.state", () => {
  it("[player.state#json] decodes three players and encodes them back to the same text", () => {
    const text = withPlayersJson(THREE_PLAYERS);

    expect(roundTrip(text)).toBe(text);
    expect(playersOf(decoded(text)).map(({ name }) => name)).toEqual(["Ann", "Bo", "Cy"]);
  });

  it("[player.state#order] encodes players before the pack", () => {
    const text = replaced(
      withPlayersJson(THREE_PLAYERS),
      `${THREE_PLAYERS}}`,
      `${THREE_PLAYERS},"game":"triumph"}`,
    );

    expect(roundTrip(text)).toBe(text);
  });

  it.each([
    ['"seat":9', "players.1.seat"],
    ['"seat":2', "players.1.seat"],
    ['"name":" Bo"', "players.1.name"],
    ['"name":"Ann"', "players.1.name"],
    ['"colour":"mauve"', "players.1.colour"],
    ['"colour":"green"', "players.1.colour"],
  ])("[player.state#invalid] rejects the second player with %s at %s", (field, path) => {
    const [key = ""] = field.split(":");
    const original = {
      '"seat"': '"seat":1',
      '"name"': '"name":"Bo"',
      '"colour"': '"colour":"red"',
    }[key];
    const players = replaced(THREE_PLAYERS, original ?? "", field);

    expect(decodeError(withPlayersJson(players))).toEqual({ code: "invalid-shape", path });
  });

  it("[player.state#count] rejects no players and nine players", () => {
    const nine = [...PLAYER_COLOURS, "red"].map(
      (colour, i) => `{"seat":${i + 1},"name":"P${i + 1}","colour":"${colour}"}`,
    );

    expect(decodeError(withPlayersJson("[]"))?.code).toBe("invalid-shape");
    expect(decodeError(withPlayersJson(`[${nine.join(",")}]`))?.code).toBe("invalid-shape");
  });
});

describe("player.default", () => {
  it("[player.default#new] gives new Generic and Triumph! games the default players and no field", () => {
    const generic = newGame();
    const triumph = newTriumphGame();

    for (const state of [generic, triumph]) {
      expect(playersOf(state)).toEqual([
        { seat: 1, name: "Player 1", colour: "red" },
        { seat: 2, name: "Player 2", colour: "blue" },
      ]);
      expect("players" in state).toBe(false);
    }
    expect(encodeJson(GameStateSchema, generic)).toBe(DEFAULT_GAME_JSON);
  });

  it("[player.default#explicit] rejects the default players written out, at players", () => {
    expect(decodeError(withPlayersJson(DEFAULT_PLAYERS_JSON))).toEqual({
      code: "invalid-shape",
      path: "players",
    });
  });

  it("[player.default#explicit] accepts the default players in a plain players list", () => {
    expect(decodeJson(PlayersSchema, DEFAULT_PLAYERS_JSON)).toEqual({
      ok: true,
      value: DEFAULT_PLAYERS,
    });
  });

  it("[player.default#explicit] leaves out the field when the players are set to the default", () => {
    const state = withPlayers(decoded(withPlayersJson(THREE_PLAYERS)), DEFAULT_PLAYERS);

    expect("players" in state).toBe(false);
    expect(encodeJson(GameStateSchema, state)).toBe(DEFAULT_GAME_JSON);
  });
});

describe("player.unit", () => {
  it("[player.unit#json] round-trips a unit of the second player", () => {
    const text = withUnitFields(',"player":2');

    expect(roundTrip(text)).toBe(text);
    expect(unitPlayerName(decoded(text))).toBe("Player 2");
  });

  it("[player.unit#tokens] encodes the player after the tokens", () => {
    const text = withUnitFields(',"tokens":[{"kind":"pinned","count":1}],"player":2');

    expect(roundTrip(text)).toBe(text);
  });

  it("[player.unit#absent] gives a unit without the field to Player 1", () => {
    expect(unitPlayerName(decoded(DEFAULT_GAME_JSON))).toBe("Player 1");
  });

  it.each([1, 3, 9])(
    "[player.unit#invalid] rejects a unit's player %i at units.0.player",
    (seat) => {
      expect(decodeError(withUnitFields(`,"player":${seat}`))).toEqual({
        code: "invalid-shape",
        path: "units.0.player",
      });
    },
  );

  it("[player.unit#invalid] rejects a unit without the field when nobody has seat 1", () => {
    const text = withPlayersJson('[{"seat":2,"name":"Ann","colour":"green"}]');

    expect(decodeError(text)).toEqual({ code: "invalid-shape", path: "units.0.player" });
  });

  it("withPlayer leaves out the field for seat 1", () => {
    const [unit] = newGame().units;
    if (unit === undefined) {
      throw new Error("no unit");
    }

    expect(withPlayer(withPlayer(unit, 2), 1)).toEqual(unit);
    expect(withPlayer(unit, 2).player).toBe(2);
  });

  it("unit.group refuses a player in its unit", () => {
    const text = `{"type":"unit.group","args":{"unit":{"id":"${ONE}","name":"G","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["${A}"],"player":2}}}`;
    const result = decodeJson(CommandSchema, text);

    expect(result.ok ? undefined : result.error.path).toBe("args.unit.player");
  });
});

describe("player.follow", () => {
  it("[player.follow#moves] keeps a moved, turned and renamed unit with Player 2", () => {
    const s0 = newGame();
    const commands: Command[] = [
      { type: "units.move", args: { unitIds: [NEW_GAME_UNIT_ID], by: { x: 100, y: 0 } } },
      { type: "unit.rotate", args: { unitId: NEW_GAME_UNIT_ID, facing: 900 } },
      { type: "unit.rename", args: { unitId: NEW_GAME_UNIT_ID, name: "Skinks" } },
    ];
    const start = { ...s0, units: s0.units.map((unit) => withPlayer(unit, 2)) };

    const end = commands.reduce((state, command) => okState(applyCommand(state, command)), start);

    expect(end.units[0]?.name).toBe("Skinks");
    expect(unitPlayerName(end)).toBe("Player 2");
  });

  it("[player.follow#ungroup] gives both ungrouped units to Player 2", () => {
    const s0 = tableWithUnits({
      unit: withPlayer(unitOf(SPEARMEN, [A, B], { type: "close-order", files: 2 }, "Spearmen"), 2),
      stands: [standAt(A, SQUARE, 0), standAt(B, SQUARE, 25)],
    });
    const command: Command = {
      type: "unit.ungroup",
      args: {
        unitId: SPEARMEN,
        units: [
          { id: ONE, name: "Spearmen 1" },
          { id: TWO, name: "Spearmen 2" },
        ],
      },
    };

    const s1 = okState(applyCommand(s0, command));

    expect(s1.units.map(({ name }) => name)).toEqual(["Spearmen 1", "Spearmen 2"]);
    expect([unitPlayerName(s1, 0), unitPlayerName(s1, 1)]).toEqual(["Player 2", "Player 2"]);
  });
});

describe("player.limits", () => {
  it("[player.limits#triumph] decodes a Triumph! game with three players", () => {
    const triumph = encodeJson(GameStateSchema, newTriumphGame());
    const text = replaced(triumph, '"rolls":[]', `"rolls":[],"players":${THREE_PLAYERS}`);

    const state = decoded(text);

    expect(state.game).toBe("triumph");
    expect(playersOf(state).map(({ name }) => name)).toEqual(["Ann", "Bo", "Cy"]);
  });
});

describe("faction.state", () => {
  const Factions =
    '[{"seat":1,"name":"Player 1","colour":"red","faction":"73c"},{"seat":2,"name":"Player 2","colour":"blue","faction":"73c"}],"game":"triumph"';

  it("[faction.state#json] decodes two players with the same faction and encodes them back to the same text", () => {
    const text = withPlayersJson(Factions);

    expect(roundTrip(text)).toBe(text);
    expect(playersOf(decoded(text)).map((player) => player.faction)).toEqual(["73c", "73c"]);
  });

  it("[faction.state#json] stores default players with a faction", () => {
    const players: Player[] = [
      { seat: 1, name: "Player 1", colour: "red", faction: "73c" },
      { seat: 2, name: "Player 2", colour: "blue" },
    ];

    expect(withPlayers(newTriumphGame(), players).players).toEqual(players);
  });

  it("[faction.state#json] decodes a faction in a Generic game", () => {
    const text = withPlayersJson(Factions.replace(',"game":"triumph"', ""));

    expect(roundTrip(text)).toBe(text);
  });

  it("[faction.state#invalid] rejects an unknown army list at the player's faction", () => {
    const text = withPlayersJson(
      replaced(Factions, '"blue","faction":"73c"', '"blue","faction":"999z"'),
    );

    expect(decodeError(text)).toEqual({ code: "invalid-shape", path: "players.1.faction" });
  });
});
