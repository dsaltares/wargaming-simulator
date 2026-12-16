import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { idsFrom, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  type DragEvent,
  type DragState,
  drawnPosition,
  IDLE_DRAG,
  reduceDrag,
} from "#/logic/drag.ts";
import { NOTHING_SELECTED, reduceSelection, type Selection } from "#/logic/selection.ts";

const STAND_ID = "stand-1";

function newGame(): GameState {
  return createNewGame({ newId: idsFrom(STAND_ID, "unit-1") });
}

type Run = { state: DragState; commands: Command[]; selection: Selection };

/** Feeds the events through reduceDrag, collecting its commands and applying its selections. */
function runFrom(game: GameState, selection: Selection, events: DragEvent[]): Run {
  let state: DragState = IDLE_DRAG;
  let selected = selection;
  const commands: Command[] = [];
  for (const event of events) {
    const result = reduceDrag(state, event, game, selected);
    state = result.state;
    if (result.command !== undefined) {
      commands.push(result.command);
    }
    if (result.select !== undefined) {
      selected = reduceSelection(selected, result.select);
    }
  }
  return { state, commands, selection: selected };
}

/** The selection of the units holding the given stands, in that order. */
function unitsOf(game: GameState, ...standIds: string[]): Selection {
  const ids = standIds.map(
    (standId) => game.units.find(({ standIds: held }) => held.includes(standId))?.id ?? "",
  );
  return { kind: "units", ids };
}

function run(game: GameState, ...events: DragEvent[]): Run {
  return runFrom(game, NOTHING_SELECTED, events);
}

function press(x: number, y: number): DragEvent {
  return { type: "press", standId: STAND_ID, point: { x, y }, shift: false, alt: false };
}

function move(x: number, y: number): DragEvent {
  return { type: "move", point: { x, y } };
}

/** The game's only stand. */
function theStand(game: GameState): Stand {
  const stand = game.stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand;
}

const RELEASE: DragEvent = { type: "release" };

/** The stand's position after applying the commands to the game. */
function positionAfter(game: GameState, commands: Command[]): { x: number; y: number } {
  const state = commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
  return theStand(state).position;
}

describe("drag", () => {
  it("[drag.move#offset] keeps the grabbed point under the pointer", () => {
    const game = newGame();
    const dragged = run(game, press(10, 10), move(200, 100));
    const { state, commands } = run(game, press(10, 10), move(200, 100), RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 190, y: 90 });
    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([
      { type: "stand.move", args: { standId: STAND_ID, to: { x: 190, y: 90 } } },
    ]);
    expect(positionAfter(game, commands)).toEqual({ x: 190, y: 90 });
  });

  it("[drag.move#offset] rounds the released position to whole mm", () => {
    const game = newGame();
    const { commands } = run(game, press(0.4, -0.2), move(100.3, 49.9), RELEASE);

    expect(commands).toEqual([
      { type: "stand.move", args: { standId: STAND_ID, to: { x: 100, y: 50 } } },
    ]);
  });

  it("[drag.clamp#east] stops the preview at the east edge, as the command does", () => {
    const game = newGame();
    const dragged = run(game, press(0, 0), move(950, 0));
    const { commands } = run(game, press(0, 0), move(950, 0), RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 902, y: 0 });
    expect(positionAfter(game, commands)).toEqual({ x: 902, y: 0 });
  });

  it("[drag.clamp#east] previews exactly what the command produces", () => {
    const game = newGame();
    const points = [
      { x: 950, y: 0 },
      { x: -2000, y: 700.5 },
      { x: 0.5, y: -0.5 },
      { x: -914.5, y: -609.5 },
      { x: 123.49, y: -456.51 },
    ];
    for (const point of points) {
      const dragged = run(game, press(3, -2), move(point.x, point.y));
      const { commands } = run(game, press(3, -2), move(point.x, point.y), RELEASE);
      const preview = drawnPosition(dragged.state, theStand(game));

      expect(commands.length > 0 ? positionAfter(game, commands) : { x: 0, y: 0 }).toEqual(preview);
    }
  });

  it("[drag.cancel#escape] restores the start and applies no command", () => {
    const game = newGame();
    const dragged = run(game, press(0, 0), move(150, 50));
    const cancelled = run(game, press(0, 0), move(150, 50), { type: "cancel" });
    const released = run(game, press(0, 0), move(150, 50), { type: "cancel" }, RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 150, y: 50 });
    expect(drawnPosition(cancelled.state, theStand(game))).toEqual({ x: 0, y: 0 });
    expect(released.state).toEqual(IDLE_DRAG);
    expect(released.commands).toEqual([]);
  });

  it("[drag.cancel#escape] ignores moves after the cancel", () => {
    const game = newGame();
    const { state, commands } = run(
      game,
      press(0, 0),
      move(150, 50),
      { type: "cancel" },
      move(300, 0),
      RELEASE,
    );

    expect(drawnPosition(state, theStand(game))).toEqual({ x: 0, y: 0 });
    expect(commands).toEqual([]);
  });

  it("[drag.cancel#click] applies no command for a press and release without moving", () => {
    const game = newGame();
    const { state, commands } = run(game, press(5, 5), RELEASE);

    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([]);
  });

  it("[drag.cancel#click] applies no command when the stand ends where it started", () => {
    const game = newGame();
    const { commands } = run(game, press(5, 5), move(100, 100), move(5.2, 4.9), RELEASE);

    expect(commands).toEqual([]);
  });

  it("ignores a press on a stand that does not exist", () => {
    const game = newGame();
    const { state, commands } = run(
      game,
      { type: "press", standId: "missing", point: { x: 0, y: 0 }, shift: false, alt: false },
      move(100, 0),
      RELEASE,
    );

    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([]);
  });

  it("ends the drag if the stand leaves the game", () => {
    const game = newGame();
    const dragging = run(game, press(0, 0)).state;
    const empty = { ...game, stands: [], units: [] };
    const moved = reduceDrag(dragging, move(100, 0), empty, NOTHING_SELECTED);

    expect(moved).toEqual({ state: IDLE_DRAG });
  });
});

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

type Placed = { id: string; x: number; round?: boolean };

/** A game on the 6 × 4 ft table: 25 mm rect stands, or round ones 25 mm across, on y = 0. */
function gameWith(...placed: Placed[]): GameState {
  return tableWith(
    ...placed.map(({ id, x, round }) => ({
      id,
      base: round ? ROUND_25 : SQUARE_25,
      position: { x, y: 0 },
      facing: 0,
    })),
  );
}

function grab(id: string, x: number, y: number, shift = false): DragEvent {
  return { type: "press", standId: id, point: { x, y }, shift, alt: false };
}

/** Where each stand is drawn during the drag. */
function drawnAll(game: GameState, state: DragState): Record<string, { x: number; y: number }> {
  return Object.fromEntries(game.stands.map((stand) => [stand.id, drawnPosition(state, stand)]));
}

/** Every stand's position after applying the commands to the game. */
function positionsAfter(
  game: GameState,
  commands: Command[],
): Record<string, { x: number; y: number }> {
  const state = commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
  return Object.fromEntries(state.stands.map(({ id, position }) => [id, position]));
}

describe("dragging the selection", () => {
  const twoStands = gameWith({ id: A, x: 0 }, { id: B, x: -200 });

  it("[drag.move#selects] dragging an unselected stand selects only it and moves it alone", () => {
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B), [
      grab(A, 0, 0),
      move(100, 100),
      RELEASE,
    ]);

    expect(selection).toEqual(unitsOf(twoStands, A));
    expect(commands).toEqual([
      { type: "stand.move", args: { standId: A, to: { x: 100, y: 100 } } },
    ]);
    expect(positionsAfter(twoStands, commands)).toEqual({
      [A]: { x: 100, y: 100 },
      [B]: { x: -200, y: 0 },
    });
  });

  it("[drag.move#selects] a press without moving leaves the selection to the click", () => {
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B), [
      grab(A, 0, 0, true),
      RELEASE,
    ]);

    expect(selection).toEqual(unitsOf(twoStands, B));
    expect(commands).toEqual([]);
  });

  it("[drag.move#group] dragging a selected stand moves the selection as one group", () => {
    const { state } = runFrom(twoStands, unitsOf(twoStands, B, A), [grab(A, 0, 0), move(100, 100)]);
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B, A), [
      grab(A, 0, 0),
      move(100, 100),
      RELEASE,
    ]);

    expect(drawnAll(twoStands, state)).toEqual({
      [A]: { x: 100, y: 100 },
      [B]: { x: -100, y: 100 },
    });
    expect(commands).toEqual([
      { type: "stands.move", args: { standIds: [A, B], by: { x: 100, y: 100 } } },
    ]);
    expect(positionsAfter(twoStands, commands)).toEqual(drawnAll(twoStands, state));
    expect(selection).toEqual(unitsOf(twoStands, B, A));
  });

  it("[drag.move#shift-adds] Shift-dragging an unselected stand adds it to the group", () => {
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B), [
      grab(A, 0, 0, true),
      move(100, 100),
      RELEASE,
    ]);

    expect(selection).toEqual(unitsOf(twoStands, B, A));
    expect(commands).toEqual([
      { type: "stands.move", args: { standIds: [A, B], by: { x: 100, y: 100 } } },
    ]);
    expect(positionsAfter(twoStands, commands)).toEqual({
      [A]: { x: 100, y: 100 },
      [B]: { x: -100, y: 100 },
    });
  });

  it("[drag.clamp#group] the group stops together at the east edge", () => {
    const game = gameWith({ id: A, x: 0 }, { id: B, x: 100 });
    const { state } = runFrom(game, unitsOf(game, A, B), [grab(A, 0, 0), move(950, 0)]);
    const { commands } = runFrom(game, unitsOf(game, A, B), [grab(A, 0, 0), move(950, 0), RELEASE]);

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 802, y: 0 }, [B]: { x: 902, y: 0 } });
    expect(positionsAfter(game, commands)).toEqual(drawnAll(game, state));
  });

  const pastRound = gameWith({ id: A, x: 0 }, { id: B, x: 100, round: true });

  it("[drag.contact#rest] the stand is drawn and placed short of the stand under the pointer", () => {
    const { state } = runFrom(pastRound, NOTHING_SELECTED, [grab(A, 0, 0), move(100, 0)]);
    const { commands } = runFrom(pastRound, NOTHING_SELECTED, [
      grab(A, 0, 0),
      move(100, 0),
      RELEASE,
    ]);

    expect(drawnAll(pastRound, state)[A]).toEqual({ x: 75, y: 0 });
    expect(commands).toEqual([{ type: "stand.move", args: { standId: A, to: { x: 75, y: 0 } } }]);
    expect(positionsAfter(pastRound, commands)[A]).toEqual({ x: 75, y: 0 });
  });

  it("[drag.contact#jump] the stand is lifted over a stand to free table", () => {
    const over = runFrom(pastRound, NOTHING_SELECTED, [grab(A, 0, 0), move(100, 0)]);
    const past = runFrom(pastRound, NOTHING_SELECTED, [grab(A, 0, 0), move(100, 0), move(200, 0)]);
    const { commands } = runFrom(pastRound, NOTHING_SELECTED, [
      grab(A, 0, 0),
      move(100, 0),
      move(200, 0),
      RELEASE,
    ]);

    expect(drawnAll(pastRound, over.state)[A]).toEqual({ x: 75, y: 0 });
    expect(drawnAll(pastRound, past.state)[A]).toEqual({ x: 200, y: 0 });
    expect(positionsAfter(pastRound, commands)[A]).toEqual({ x: 200, y: 0 });
  });

  it("[drag.contact#through] the stand passes over one stand and stops short of the next", () => {
    const game = gameWith(
      { id: A, x: 0 },
      { id: B, x: 100, round: true },
      { id: C, x: 200, round: true },
    );
    const { state } = runFrom(game, NOTHING_SELECTED, [grab(A, 0, 0), move(200, 0)]);
    const { commands } = runFrom(game, NOTHING_SELECTED, [grab(A, 0, 0), move(200, 0), RELEASE]);

    expect(drawnAll(game, state)[A]).toEqual({ x: 175, y: 0 });
    expect(positionsAfter(game, commands)[A]).toEqual({ x: 175, y: 0 });
  });
});
