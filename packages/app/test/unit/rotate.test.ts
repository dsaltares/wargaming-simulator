import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import {
  drawnFacing,
  handleCentre,
  IDLE_ROTATE,
  type RotateEvent,
  type RotateState,
  reduceRotate,
  showsHandle,
} from "../../src/logic/rotate.ts";

const STAND_ID = "stand-1";

function newGame(): GameState {
  return createNewGame({ newId: () => STAND_ID });
}

function gameWith(stand: Omit<Stand, "id">): GameState {
  return { table: { width: 1829, depth: 1219 }, stands: [{ id: STAND_ID, ...stand }] };
}

function theStand(game: GameState): Stand {
  const stand = game.stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand;
}

/** Feeds the events through reduceRotate, collecting every command it emits. */
function run(game: GameState, ...events: RotateEvent[]) {
  let state: RotateState = IDLE_ROTATE;
  const commands: Command[] = [];
  for (const event of events) {
    const result = reduceRotate(state, event, game);
    state = result.state;
    if (result.command !== undefined) {
      commands.push(result.command);
    }
  }
  return { state, commands, drawn: drawnFacing(state, theStand(game)) };
}

const PRESS: RotateEvent = { type: "press", standId: STAND_ID };
const RELEASE: RotateEvent = { type: "release" };

function move(x: number, y: number, shift = false): RotateEvent {
  return { type: "move", point: { x, y }, shift };
}

function facingAfter(game: GameState, commands: Command[]): number {
  const state = commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
  return theStand(state).facing;
}

describe("rotate handle", () => {
  it("[rotate.handle#north] sits 15 mm beyond the front of a stand facing north", () => {
    const centre = handleCentre(theStand(newGame()), 0);

    expect(centre.x).toBeCloseTo(0, 6);
    expect(centre.y).toBeCloseTo(27.5, 6);
  });

  it("[rotate.handle#turned] sits 15 mm beyond the front of a turned oval", () => {
    const game = gameWith({
      base: { shape: "oval", width: 35, depth: 60 },
      position: { x: 100, y: 0 },
      facing: 900,
    });

    const centre = handleCentre(theStand(game), 900);

    expect(centre.x).toBeCloseTo(145, 6);
    expect(centre.y).toBeCloseTo(0, 6);
  });

  it("[rotate.handle#turned] follows the drawn facing and round bases' radius", () => {
    const game = gameWith({
      base: { shape: "round", diameter: 40 },
      position: { x: 0, y: 0 },
      facing: 0,
    });

    const centre = handleCentre(theStand(game), 1800);

    expect(centre.x).toBeCloseTo(0, 6);
    expect(centre.y).toBeCloseTo(-35, 6);
  });

  it("[rotate.handle#hidden] shows only for exactly one selected stand and no drag", () => {
    expect(showsHandle([], false)).toBe(false);
    expect(showsHandle(["A", "B"], false)).toBe(false);
    expect(showsHandle(["A"], true)).toBe(false);
    expect(showsHandle(["A"], false)).toBe(true);
  });
});

describe("rotate drag", () => {
  it("[rotate.drag#east] turning to face (100, 0) applies one stand.rotate to 900", () => {
    const game = newGame();
    const { state, commands } = run(game, PRESS, move(100, 0), RELEASE);

    expect(state).toEqual(IDLE_ROTATE);
    expect(commands).toEqual([{ type: "stand.rotate", args: { standId: STAND_ID, facing: 900 } }]);
    expect(facingAfter(game, commands)).toBe(900);
  });

  it("[rotate.drag#east] faces west and south-west across the 0/3600 wrap", () => {
    const game = newGame();

    expect(run(game, PRESS, move(-100, 0)).drawn).toBe(2700);
    expect(run(game, PRESS, move(-100, -100)).drawn).toBe(2250);
    expect(run(game, PRESS, move(-0.01, 100)).drawn).toBe(0);
  });

  it("[rotate.drag#precision] tenths without Shift, 15° with Shift, and no command", () => {
    const game = newGame();
    const plain = run(game, PRESS, move(100, 30));
    const shifted = run(game, PRESS, move(100, 30), move(100, 30, true));

    expect(plain.drawn).toBe(733);
    expect(shifted.drawn).toBe(750);
    expect(theStand(game).facing).toBe(0);
    expect(plain.commands).toEqual([]);
    expect(shifted.commands).toEqual([]);
  });

  it("[rotate.drag#escape] a cancel restores the facing and applies no command", () => {
    const game = newGame();
    const turned = run(game, PRESS, move(100, 0));
    const cancelled = run(game, PRESS, move(100, 0), { type: "cancel" }, RELEASE);

    expect(turned.drawn).toBe(900);
    expect(cancelled.drawn).toBe(0);
    expect(cancelled.state).toEqual(IDLE_ROTATE);
    expect(cancelled.commands).toEqual([]);
  });

  it("[rotate.drag#escape] a release with no change applies no command", () => {
    const { commands } = run(newGame(), PRESS, move(0, 100), RELEASE);

    expect(commands).toEqual([]);
  });

  it("[rotate.drag#edge] a turn stops at the table edge, as the command does", () => {
    const game = gameWith({
      base: { shape: "rect", width: 25, depth: 25 },
      position: { x: 902, y: 0 },
      facing: 0,
    });
    const { drawn } = run(game, PRESS, move(912, 10));
    const { commands } = run(game, PRESS, move(912, 10), RELEASE);

    expect(drawn).toBe(23);
    expect(facingAfter(game, commands)).toBe(23);
  });
});
