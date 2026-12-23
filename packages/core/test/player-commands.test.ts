import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import {
  DEFAULT_PLAYERS,
  type Player,
  playerOfUnit,
  playersOf,
  withPlayer,
} from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const ONE = "OneXXXXXXXXXXXXXXXXXX";
const TWO = "TwoXXXXXXXXXXXXXXXXXX";
const NEW_UNIT = "NewUnitXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const PLAYERS_SET_JSON =
  '{"type":"players.set","args":{"players":[{"seat":1,"name":"Player 1","colour":"red"},{"seat":2,"name":"Player 2","colour":"blue"}]}}';
const UNITS_SET_PLAYER_JSON =
  '{"type":"units.set-player","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"player":1}}';
const THREE_PLAYERS: Player[] = [
  { seat: 1, name: "Ann", colour: "green" },
  { seat: 2, name: "Player 2", colour: "blue" },
  { seat: 3, name: "Cy", colour: "red" },
];

function decodePath(text: string): string | undefined {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : `${result.error.code} ${result.error.path}`;
}

function setPlayers(players: readonly Player[]): Command {
  return { type: "players.set", args: { players: [...players] } };
}

function setPlayer(unitIds: string[], player: Seat): Command {
  return { type: "units.set-player", args: { unitIds, player } };
}

function unitPlayerName(state: GameState, unitId: string): string | undefined {
  const unit = state.units.find(({ id }) => id === unitId);
  return unit === undefined ? undefined : playerOfUnit(state, unit)?.name;
}

/** Two one-stand units side by side, `ONE` with stand `A` and `TWO` with stand `B`. */
function twoUnits(seatOne: Seat, seatTwo: Seat): GameState {
  return tableWithUnits(
    { unit: withPlayer(unitOf(ONE, [A]), seatOne), stands: [standAt(A, SQUARE, 0)] },
    { unit: withPlayer(unitOf(TWO, [B]), seatTwo), stands: [standAt(B, SQUARE, 100)] },
  );
}

function groupAb(): Command {
  return {
    type: "unit.group",
    args: { unit: { id: NEW_UNIT, name: "Group", formation: LONE_SKIRMISH, standIds: [A, B] } },
  };
}

describe("player.commands", () => {
  it.each([PLAYERS_SET_JSON, UNITS_SET_PLAYER_JSON])(
    "[player.commands#json] round-trips %s",
    (text) => {
      const result = decodeJson(CommandSchema, text);
      if (!result.ok) {
        throw new Error(result.error.message);
      }

      expect(encodeJson(CommandSchema, result.value)).toBe(text);
    },
  );

  it("[player.commands#invalid] rejects a repeated colour at args.players.1.colour", () => {
    const text = PLAYERS_SET_JSON.replace('"colour":"blue"', '"colour":"red"');

    expect(decodePath(text)).toBe("invalid-shape args.players.1.colour");
  });

  it("[player.commands#invalid] rejects seat 0 at args.player", () => {
    const text = UNITS_SET_PLAYER_JSON.replace('"player":1', '"player":0');

    expect(decodePath(text)).toBe("invalid-shape args.player");
  });
});

describe("player.set", () => {
  it("[player.set#replace] sets three players in one undo step", () => {
    const store = createGameStore(newGame());

    store.dispatch(setPlayers(THREE_PLAYERS));

    expect(playersOf(store.getState())).toEqual(THREE_PLAYERS);
    expect(unitPlayerName(store.getState(), NEW_GAME_UNIT_ID)).toBe("Ann");
    expect(store.undo()).toBe(true);
    expect(playersOf(store.getState())).toEqual(DEFAULT_PLAYERS);
    expect("players" in store.getState()).toBe(false);
  });

  it("[player.set#default] leaves out the field when set back to the default players", () => {
    const s1 = okState(applyCommand(newGame(), setPlayers(THREE_PLAYERS)));

    const s2 = okState(applyCommand(s1, setPlayers(DEFAULT_PLAYERS)));

    expect("players" in s2).toBe(false);
    expect(s2).toEqual(newGame());
  });

  it("[player.set#has-units] refuses to drop the player of the game's unit", () => {
    const command = setPlayers([{ seat: 2, name: "Player 2", colour: "blue" }]);

    expect(rejectedCode(newGame(), command)).toBe("player-has-units");
  });

  it("succeeds with an equal state when setting the current players", () => {
    const s1 = okState(applyCommand(newGame(), setPlayers(THREE_PLAYERS)));

    expect(okState(applyCommand(s1, setPlayers(THREE_PLAYERS)))).toEqual(s1);
    expect(okState(applyCommand(newGame(), setPlayers(DEFAULT_PLAYERS)))).toEqual(newGame());
  });
});

describe("player.set-units", () => {
  it("[player.set-units#give] hands both units over and the first one back", () => {
    const s0 = twoUnits(1, 1);

    const s1 = okState(applyCommand(s0, setPlayer([ONE, TWO], 2)));
    const s2 = okState(applyCommand(s1, setPlayer([ONE], 1)));

    expect(s1.units.map(({ player }) => player)).toEqual([2, 2]);
    expect("player" in (s2.units[0] ?? {})).toBe(false);
    expect(s2.units[1]?.player).toBe(2);
    expect(s2.stands).toEqual(s0.stands);
    expect(s1.stands).toEqual(s0.stands);
  });

  it.each([
    [[NEW_GAME_UNIT_ID], 3, "player-not-found"],
    [[UNKNOWN], 2, "unit-not-found"],
    [[], 2, "invalid-unit-list"],
    [[NEW_GAME_UNIT_ID, NEW_GAME_UNIT_ID], 2, "invalid-unit-list"],
  ] as const)("[player.set-units#errors] %j to seat %i fails with %s", (unitIds, seat, code) => {
    expect(rejectedCode(newGame(), setPlayer([...unitIds], seat))).toBe(code);
  });

  it("succeeds with an equal state when setting the current player", () => {
    const s0 = twoUnits(1, 2);

    expect(okState(applyCommand(s0, setPlayer([ONE], 1)))).toEqual(s0);
    expect(okState(applyCommand(s0, setPlayer([TWO], 2)))).toEqual(s0);
  });
});

describe("player.add-units", () => {
  function addUnit(seat: Seat): Extract<Command, { type: "unit.add" }>["args"] {
    return { unit: withPlayer(unitOf(NEW_UNIT, [A]), seat), stands: [standAt(A, SQUARE, 300)] };
  }

  it("[player.add-units#unknown] refuses a seat nobody has, and adds one of Player 2", () => {
    const s0 = newGame();
    const paste: Command = {
      type: "table.paste",
      args: { units: [addUnit(3)], terrain: [], looseTokens: [] },
    };

    expect(rejectedCode(s0, { type: "unit.add", args: addUnit(3) })).toBe("player-not-found");
    expect(rejectedCode(s0, paste)).toBe("player-not-found");
    const s1 = okState(applyCommand(s0, { type: "unit.add", args: addUnit(2) }));
    expect(unitPlayerName(s1, NEW_UNIT)).toBe("Player 2");
  });
});

describe("player.group", () => {
  it("[player.group#same] gives the grouped unit to Player 2", () => {
    const s1 = okState(applyCommand(twoUnits(2, 2), groupAb()));

    expect(s1.units.map(({ id }) => id)).toEqual([NEW_UNIT]);
    expect(unitPlayerName(s1, NEW_UNIT)).toBe("Player 2");
  });

  it("[player.group#same] leaves out the field for units of Player 1", () => {
    const s1 = okState(applyCommand(twoUnits(1, 1), groupAb()));

    expect("player" in (s1.units[0] ?? {})).toBe(false);
  });

  it("[player.group#mixed] refuses stands of both players", () => {
    const s0 = twoUnits(1, 2);

    expect(rejectedCode(s0, groupAb())).toBe("mixed-players");
    expect(s0.units.map(({ id }) => id)).toEqual([ONE, TWO]);
  });

  it("[player.group#args] refuses a player in the args at args.unit.player", () => {
    const text =
      '{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"],"player":2}}}';

    expect(decodePath(text)).toBe("invalid-shape args.unit.player");
  });
});
