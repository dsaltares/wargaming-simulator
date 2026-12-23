import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema, type Stand } from "#/model/game-state.ts";
import { DEFAULT_PLAYERS } from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import type { Unit } from "#/model/unit.ts";
import type { Troop } from "#/triumph/troop.ts";
import { okState, standAt, unitOf } from "#test/fixtures.ts";

const BASE = { shape: "rect", width: 40, depth: 30 } as const;
const KNIGHTS: Troop = { type: "knights" };
const KNIGHTS_GENERAL: Troop = { type: "knights", general: true };
const SPEAR: Troop = { type: "spear" };

function standId(letter: string): string {
  return letter.repeat(21);
}

function unitId(letter: string): string {
  return `U${letter.repeat(20)}`;
}

interface Lone {
  letter: string;
  seat: Seat;
  troop: Troop;
}

/** A stand alone in its unit, named by `letter`, placed by its order. */
function lone({ letter, seat, troop }: Lone, index: number): { unit: Unit; stand: Stand } {
  const stand = { ...standAt(standId(letter), BASE, -400 + index * 100), troop };
  const unit = unitOf(unitId(letter), [stand.id]);
  return { unit: seat === 1 ? unit : { ...unit, player: seat }, stand };
}

function triumph(...lones: Lone[]): GameState {
  const placed = lones.map(lone);
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [],
    stands: placed.map(({ stand }) => stand),
    players: [...DEFAULT_PLAYERS, { seat: 3, name: "Player 3", colour: "green" }],
    units: placed.map(({ unit }) => unit),
    rolls: [],
    game: "triumph",
  };
}

function generals(state: GameState): string[] {
  return state.stands.filter(({ troop }) => troop?.general === true).map(({ id }) => id);
}

function troopOf(state: GameState, letter: string): Troop | undefined {
  return state.stands.find(({ id }) => id === standId(letter))?.troop;
}

function setGeneral(letter: string): Command {
  return { type: "stand.set-general", args: { standId: standId(letter), general: true } };
}

function give(letters: string[], player: Seat): Command {
  return { type: "units.set-player", args: { unitIds: letters.map(unitId), player } };
}

function pasted(letter: string, seat: Seat, troop: Troop, x: number) {
  const { unit, stand } = lone({ letter, seat, troop }, 0);
  return { unit, stands: [{ ...stand, position: { x, y: 300 } }] };
}

describe("one general per player", () => {
  it("[troop.one-general#players] makes C the general of Player 1 alone; one undo brings A back", () => {
    const before = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 2, troop: KNIGHTS_GENERAL },
      { letter: "C", seat: 1, troop: SPEAR },
    );
    const store = createGameStore(before);

    expect(store.dispatch(setGeneral("C")).ok).toBe(true);
    expect(generals(store.getState())).toEqual([standId("B"), standId("C")]);
    expect(troopOf(store.getState(), "A")).toEqual(KNIGHTS);

    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(before);
  });

  it("leaves the state as it is when the stand is the player's only general already", () => {
    const before = triumph({ letter: "A", seat: 1, troop: KNIGHTS_GENERAL });

    expect(okState(applyCommand(before, setGeneral("A")))).toEqual(before);
  });

  it("[troop.one-general#load] decodes a game with two generals of Player 1, both still generals", () => {
    const game = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 1, troop: KNIGHTS_GENERAL },
    );
    const decoded = decodeJson(GameStateSchema, encodeJson(GameStateSchema, game));
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(generals(decoded.value)).toEqual([standId("A"), standId("B")]);
  });

  it("replays an old history that named two generals, leaving the later one", () => {
    const before = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS },
      { letter: "B", seat: 1, troop: KNIGHTS },
    );
    const after = [setGeneral("A"), setGeneral("B")].reduce(
      (state, command) => okState(applyCommand(state, command)),
      before,
    );

    expect(generals(after)).toEqual([standId("B")]);
  });

  it("keeps the last of several generals pasted together, and the other players' generals", () => {
    const before = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 2, troop: KNIGHTS_GENERAL },
    );
    const command: Command = {
      type: "table.paste",
      args: {
        units: [
          pasted("D", 1, KNIGHTS_GENERAL, -100),
          pasted("E", 1, KNIGHTS_GENERAL, 0),
          pasted("F", 3, KNIGHTS_GENERAL, 100),
        ],
        terrain: [],
        looseTokens: [],
      },
    };

    expect(generals(okState(applyCommand(before, command)))).toEqual([
      standId("B"),
      standId("E"),
      standId("F"),
    ]);
  });
});

describe("a general given to another player", () => {
  it("[troop.transfer-general#taken] makes A ordinary when Player 2 has the general B", () => {
    const before = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 2, troop: KNIGHTS_GENERAL },
    );
    const after = okState(applyCommand(before, give(["A"], 2)));

    expect(generals(after)).toEqual([standId("B")]);
    expect(troopOf(after, "A")).toEqual(KNIGHTS);
    expect(after.units[0]?.player).toBe(2);
  });

  it("[troop.transfer-general#free] keeps A the general when Player 2 has none", () => {
    const before = triumph({ letter: "A", seat: 1, troop: KNIGHTS_GENERAL });
    const after = okState(applyCommand(before, give(["A"], 2)));

    expect(troopOf(after, "A")).toEqual(KNIGHTS_GENERAL);
    expect(after.units[0]?.player).toBe(2);
  });

  it("keeps the first arriving general in the game's order, whatever the order of unitIds", () => {
    const before = triumph(
      { letter: "A", seat: 1, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 3, troop: KNIGHTS_GENERAL },
    );
    const after = okState(applyCommand(before, give(["B", "A"], 2)));

    expect(generals(after)).toEqual([standId("A")]);
  });

  it("doesn't count a listed unit the player has already as arriving", () => {
    const before = triumph(
      { letter: "A", seat: 2, troop: KNIGHTS_GENERAL },
      { letter: "B", seat: 1, troop: KNIGHTS_GENERAL },
    );
    const after = okState(applyCommand(before, give(["A", "B"], 2)));

    expect(generals(after)).toEqual([standId("A")]);
  });
});
