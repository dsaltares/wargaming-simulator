import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  idsFrom,
  LONE_SKIRMISH,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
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
const UNIT_ID = "unit-1";

function newGame(): GameState {
  return createNewGame({ newId: idsFrom(STAND_ID, UNIT_ID) });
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

function move(x: number, y: number, shift = false): DragEvent {
  return { type: "move", point: { x, y }, shift };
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
  it("[drag.move#centre] dragging from the centre applies one units.move naming the unit", () => {
    const game = newGame();
    const { commands } = run(game, press(0, 0), move(300, 0), RELEASE);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 300, y: 0 } } },
    ]);
    expect(positionAfter(game, commands)).toEqual({ x: 300, y: 0 });
  });

  it("[drag.move#preview] the stand is drawn under the pointer before release", () => {
    const game = newGame();
    const { state, commands } = run(game, press(0, 0), move(150, 50));

    expect(drawnPosition(state, theStand(game))).toEqual({ x: 150, y: 50 });
    expect(commands).toEqual([]);
  });

  it("[drag.move#offset] keeps the grabbed point under the pointer", () => {
    const game = newGame();
    const dragged = run(game, press(10, 10), move(200, 100));
    const { state, commands } = run(game, press(10, 10), move(200, 100), RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 190, y: 90 });
    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 190, y: 90 } } },
    ]);
    expect(positionAfter(game, commands)).toEqual({ x: 190, y: 90 });
  });

  it("[drag.move#offset] rounds the released position to whole mm", () => {
    const game = newGame();
    const { commands } = run(game, press(0.4, -0.2), move(100.3, 49.9), RELEASE);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 100, y: 50 } } },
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

  it("[drag.move#selects] dragging an unselected stand selects only its unit and moves it", () => {
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B), [
      grab(A, 0, 0),
      move(100, 100),
      RELEASE,
    ]);

    expect(selection).toEqual(unitsOf(twoStands, A));
    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: unitsOf(twoStands, A).ids, by: { x: 100, y: 100 } } },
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
      {
        type: "units.move",
        args: { unitIds: unitsOf(twoStands, B, A).ids, by: { x: 100, y: 100 } },
      },
    ]);
    expect(positionsAfter(twoStands, commands)).toEqual(drawnAll(twoStands, state));
    expect(selection).toEqual(unitsOf(twoStands, B, A));
  });

  it("[drag.move#shift-adds] Shift-dragging an unselected stand adds it to the group", () => {
    const { commands, selection } = runFrom(twoStands, unitsOf(twoStands, B), [
      grab(A, 0, 0, true),
      move(0, 100, true),
      RELEASE,
    ]);

    expect(selection).toEqual(unitsOf(twoStands, B, A));
    expect(commands).toEqual([
      {
        type: "units.move",
        args: { unitIds: unitsOf(twoStands, B, A).ids, by: { x: 0, y: 100 } },
      },
    ]);
    expect(positionsAfter(twoStands, commands)).toEqual({
      [A]: { x: 0, y: 100 },
      [B]: { x: -200, y: 100 },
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
    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: unitsOf(pastRound, A).ids, by: { x: 75, y: 0 } } },
    ]);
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

const S1 = REGIMENT_STAND_IDS[0] ?? "";
const S2 = REGIMENT_STAND_IDS[1] ?? "";
const S5 = REGIMENT_STAND_IDS[4] ?? "";
const S7 = REGIMENT_STAND_IDS[6] ?? "";
const SKIRMISH_ID = "skirmish-unit-000000";

function altGrab(id: string, x: number, y: number, shift = false): DragEvent {
  return { type: "press", standId: id, point: { x, y }, shift, alt: true };
}

/** A move whose pointer is over `standId`, or over no stand, looking through the dragged one. */
function hoverMove(x: number, y: number, hoverStandId: string | null): DragEvent {
  return { type: "move", point: { x, y }, shift: false, hoverStandId };
}

function swapTarget(state: DragState): string | undefined {
  return state.kind === "dragging" ? state.swap?.targetId : undefined;
}

/** The regiment of `state.close-order#layout` and a one-stand unit of 25 mm rect `A` at (200, 0). */
function regimentAndLoneStand(): GameState {
  const regiment = regimentOfSeven();
  const lone = unitOf("lone-unit-0000000000", [A], LONE_SKIRMISH);
  return {
    ...regiment,
    stands: [...regiment.stands, standAt(A, SQUARE_25, 200)],
    units: [...regiment.units, lone],
  };
}

/** A skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (50, 0). */
function skirmishPair(): GameState {
  return tableWithUnits({
    unit: unitOf(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
    stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 50)],
  });
}

describe("dragging units and stands", () => {
  it("[drag.move#regiment] dragging any stand moves the whole regiment", () => {
    const game = regimentOfSeven();
    const { state } = run(game, grab(S5, 25, -25), move(125, -25));
    const { commands } = run(game, grab(S5, 25, -25), move(125, -25), RELEASE);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [REGIMENT_UNIT_ID], by: { x: 100, y: 0 } } },
    ]);
    const after = positionsAfter(game, commands);
    expect(after[S1]).toEqual({ x: 100, y: 0 });
    expect(after[S7]).toEqual({ x: 100, y: -50 });
    expect(drawnAll(game, state)).toEqual(after);
  });

  it("[drag.alt#stand] Alt-dragging moves one skirmish stand with stand.move", () => {
    const game = skirmishPair();
    const { commands, selection } = runFrom(game, { kind: "units", ids: [SKIRMISH_ID] }, [
      altGrab(A, 0, 0),
      move(0, 100),
      RELEASE,
    ]);

    expect(commands).toEqual([{ type: "stand.move", args: { standId: A, to: { x: 0, y: 100 } } }]);
    expect(positionsAfter(game, commands)).toEqual({ [A]: { x: 0, y: 100 }, [B]: { x: 50, y: 0 } });
    expect(selection).toEqual({ kind: "stands", ids: [A] });
  });

  it("[drag.alt#stand] Alt-dragging several selected stands applies one stands.move", () => {
    const game = skirmishPair();
    const { commands, selection } = runFrom(game, { kind: "stands", ids: [B] }, [
      altGrab(A, 0, 0, true),
      move(0, 100),
      RELEASE,
    ]);

    expect(selection).toEqual({ kind: "stands", ids: [B, A] });
    expect(commands).toEqual([
      { type: "stands.move", args: { standIds: [A, B], by: { x: 0, y: 100 } } },
    ]);
    expect(positionsAfter(game, commands)).toEqual({
      [A]: { x: 0, y: 100 },
      [B]: { x: 50, y: 100 },
    });
  });

  it("[drag.alt#close-order] Alt-dragging a regiment's stand moves nothing", () => {
    const game = regimentOfSeven();
    const { commands, selection, state } = run(game, altGrab(S5, 25, -25), move(300, 0), RELEASE);

    expect(commands).toEqual([]);
    expect(drawnAll(game, state)).toEqual(positionsAfter(game, []));
    expect(selection).toEqual({ kind: "stands", ids: [S5] });
  });

  it("[drag.alt#close-order-several] several selected regiment stands neither move nor swap", () => {
    const game = regimentOfSeven();
    const selected: Selection = { kind: "stands", ids: [S1, S2] };
    const dragging = runFrom(game, selected, [altGrab(S1, 0, 0), hoverMove(25, -25, S5)]);
    const released = runFrom(game, selected, [altGrab(S1, 0, 0), hoverMove(25, -25, S5), RELEASE]);

    expect(drawnAll(game, dragging.state)).toEqual(positionsAfter(game, []));
    expect(swapTarget(dragging.state)).toBeUndefined();
    expect(released.commands).toEqual([]);
  });
});

describe("swapping a regiment's stands", () => {
  it("[drag.swap#swap] S1 is drawn under the pointer, targets S5 and swaps on release", () => {
    const game = regimentOfSeven();
    const { state } = run(game, altGrab(S1, 0, 0), hoverMove(25, -25, S5));
    const { commands, selection } = run(game, altGrab(S1, 0, 0), hoverMove(25, -25, S5), RELEASE);

    expect(drawnAll(game, state)).toEqual({
      ...positionsAfter(game, []),
      [S1]: { x: 25, y: -25 },
    });
    expect(swapTarget(state)).toBe(S5);
    expect(commands).toEqual([
      { type: "unit.swap", args: { unitId: REGIMENT_UNIT_ID, a: S1, b: S5 } },
    ]);
    const after = positionsAfter(game, commands);
    expect(after[S1]).toEqual({ x: 25, y: -25 });
    expect(after[S5]).toEqual({ x: 0, y: 0 });
    expect(selection).toEqual({ kind: "stands", ids: [S1] });
  });

  it("[drag.swap#swap] the drawn stand is not clamped or stopped by contact", () => {
    const game = regimentOfSeven();
    const { state } = run(game, altGrab(S1, 5, 5), hoverMove(2000, 30, null));

    expect(drawnAll(game, state)[S1]).toEqual({ x: 1995, y: 25 });
  });

  it("[drag.swap#swap] moving off the target drops it and releases without a command", () => {
    const game = regimentOfSeven();
    const { state, commands } = run(
      game,
      altGrab(S1, 0, 0),
      hoverMove(25, -25, S5),
      hoverMove(300, 0, null),
      RELEASE,
    );
    const moved = run(game, altGrab(S1, 0, 0), hoverMove(25, -25, S5), hoverMove(300, 0, null));

    expect(swapTarget(moved.state)).toBeUndefined();
    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([]);
  });

  it("[drag.swap#escape] Escape cancels the swap: no command and S1 is drawn in its slot", () => {
    const game = regimentOfSeven();
    const { state, commands } = run(
      game,
      altGrab(S1, 0, 0),
      hoverMove(25, -25, S5),
      { type: "cancel" },
      RELEASE,
    );

    expect(commands).toEqual([]);
    expect(swapTarget(state)).toBeUndefined();
    expect(drawnAll(game, state)).toEqual(positionsAfter(game, []));
  });

  it("[drag.swap#other-unit] another unit's stand is no swap target", () => {
    const game = regimentAndLoneStand();
    const { state } = run(game, altGrab(S1, 0, 0), hoverMove(200, 0, A));
    const { commands } = run(game, altGrab(S1, 0, 0), hoverMove(200, 0, A), RELEASE);

    expect(swapTarget(state)).toBeUndefined();
    expect(commands).toEqual([]);
  });
});

describe("dragging straight", () => {
  it("[drag.straight#turned] Shift keeps a units drag on its facing line", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0, 0, 450));
    const { state } = run(game, grab(A, 0, 0), move(100, 0, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 50, y: 50 } });
  });

  it("[drag.straight#contact] Shift stops the units drag short of a stand on the line", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, ROUND_25, 0, 100));
    const { state } = run(game, grab(A, 0, 0), move(20, 100, true));

    expect(drawnAll(game, state)[A]).toEqual({ x: 0, y: 75 });
  });

  it("a units drag of a skirmish unit follows the unit's facing", () => {
    const game = skirmishFacingApart();
    const { state } = run(game, grab(B, 50, 0), move(150, 30, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 0, y: 30 }, [B]: { x: 50, y: 30 } });
  });

  it("an Alt-dragged stand follows its own facing", () => {
    const game = skirmishFacingApart();
    const { commands } = run(game, altGrab(B, 50, 0), move(150, 30, true), RELEASE);

    expect(commands).toEqual([{ type: "stand.move", args: { standId: B, to: { x: 150, y: 0 } } }]);
  });

  it("stops on the line at the table edge rather than sliding along it", () => {
    const game = tableWith({ ...standAt(A, ROUND_25, 850, 0, 450) });
    const { state } = run(game, grab(A, 850, 0), move(950, 100, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 902, y: 52 } });
  });

  it("Shift off follows the pointer as before", () => {
    const game = skirmishFacingApart();
    const { state } = run(game, grab(B, 50, 0), move(150, 30));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 100, y: 30 }, [B]: { x: 150, y: 30 } });
  });

  it("a swap drag ignores Shift", () => {
    const game = regimentOfSeven();
    const plain = run(game, altGrab(S1, 0, 0), hoverMove(25, -25, S5));
    const straight = run(game, altGrab(S1, 0, 0), {
      type: "move",
      point: { x: 25, y: -25 },
      shift: true,
      hoverStandId: S5,
    });

    expect(straight.state).toEqual(plain.state);
    expect(drawnAll(game, straight.state)[S1]).toEqual({ x: 25, y: -25 });
  });
});

/** A skirmish unit of round 25 mm stands `A` at (0, 0) facing 0 (first) and `B` at (50, 0) facing 900. */
function skirmishFacingApart(): GameState {
  return tableWithUnits({
    unit: unitOf(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
    stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 50, 0, 900)],
  });
}
