import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { footprint } from "@wargaming/core/model/footprint.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { standsOverlap } from "@wargaming/core/model/overlap.ts";
import { cosF, sinF } from "@wargaming/core/model/trig.ts";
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
  type DrawnStand,
  drawnStand,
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
  return { type: "move", point: { x, y }, shift, snap: false };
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

    expect(drawnStand(state, theStand(game), game).position).toEqual({ x: 150, y: 50 });
    expect(commands).toEqual([]);
  });

  it("[drag.move#offset] keeps the grabbed point under the pointer", () => {
    const game = newGame();
    const dragged = run(game, press(10, 10), move(200, 100));
    const { state, commands } = run(game, press(10, 10), move(200, 100), RELEASE);

    expect(drawnStand(dragged.state, theStand(game), game).position).toEqual({ x: 190, y: 90 });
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

    expect(drawnStand(dragged.state, theStand(game), game).position).toEqual({ x: 902, y: 0 });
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
      const preview = drawnStand(dragged.state, theStand(game), game).position;

      expect(commands.length > 0 ? positionAfter(game, commands) : { x: 0, y: 0 }).toEqual(preview);
    }
  });

  it("[drag.cancel#escape] restores the start and applies no command", () => {
    const game = newGame();
    const dragged = run(game, press(0, 0), move(150, 50));
    const cancelled = run(game, press(0, 0), move(150, 50), { type: "cancel" });
    const released = run(game, press(0, 0), move(150, 50), { type: "cancel" }, RELEASE);

    expect(drawnStand(dragged.state, theStand(game), game).position).toEqual({ x: 150, y: 50 });
    expect(drawnStand(cancelled.state, theStand(game), game).position).toEqual({ x: 0, y: 0 });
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

    expect(drawnStand(state, theStand(game), game).position).toEqual({ x: 0, y: 0 });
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
  return Object.fromEntries(
    game.stands.map((stand) => [stand.id, drawnStand(state, stand, game).position]),
  );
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

function overlapAfter(game: GameState, commands: Command[], a: string, b: string): boolean {
  const after = gameAfter(game, commands);
  return standsOverlap(standIn(after, a), standIn(after, b));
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
    expect(overlapAfter(pastRound, commands, A, B)).toBe(false);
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
    expect(overlapAfter(game, commands, A, B)).toBe(false);
    expect(overlapAfter(game, commands, A, C)).toBe(false);
  });
});

const S1 = REGIMENT_STAND_IDS[0] ?? "";
const S2 = REGIMENT_STAND_IDS[1] ?? "";
const S3 = REGIMENT_STAND_IDS[2] ?? "";
const S5 = REGIMENT_STAND_IDS[4] ?? "";
const S7 = REGIMENT_STAND_IDS[6] ?? "";
const SKIRMISH_ID = "skirmish-unit-000000";

function altGrab(id: string, x: number, y: number, shift = false): DragEvent {
  return { type: "press", standId: id, point: { x, y }, shift, alt: true };
}

/** A move whose pointer is over `standId`, or over no stand, looking through the dragged one. */
function hoverMove(x: number, y: number, hoverStandId: string | null): DragEvent {
  return { type: "move", point: { x, y }, shift: false, snap: false, hoverStandId };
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
    const dragging = run(game, altGrab(S5, 25, -25), move(300, 0));
    const { commands, selection, state } = run(game, altGrab(S5, 25, -25), move(300, 0), RELEASE);

    expect(drawnAll(game, dragging.state)[S5]).toEqual({ x: 300, y: 0 });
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
    const released = run(game, altGrab(S1, 0, 0), hoverMove(200, 0, A), RELEASE);

    expect(swapTarget(state)).toBeUndefined();
    expect(drawnAll(game, state)[S1]).toEqual({ x: 200, y: 0 });
    expect(released.commands).toEqual([]);
    expect(drawnAll(game, released.state)[S1]).toEqual({ x: 0, y: 0 });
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

  it("[drag.straight#ahead] a stand moves straight ahead to (0, 200) with one units.move", () => {
    const game = newGame();
    const { state, commands } = run(game, press(0, 0), move(40, 200, true), RELEASE);
    const dragged = run(game, press(0, 0), move(40, 200, true));

    expect(state).toEqual(IDLE_DRAG);
    expect(drawnStand(dragged.state, theStand(game), game).position).toEqual({ x: 0, y: 200 });
    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 0, y: 200 } } },
    ]);
    expect(positionAfter(game, commands)).toEqual({ x: 0, y: 200 });
  });

  it("[drag.straight#back] a stand moves straight back to (0, -100)", () => {
    const game = newGame();
    const { state, commands } = run(game, press(0, 0), move(-30, -100, true));

    expect(drawnStand(state, theStand(game), game).position).toEqual({ x: 0, y: -100 });
    expect(commands).toEqual([]);
  });

  it("[drag.straight#group] A's facing moves A and B straight ahead with one units.move", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200, 0, 900));
    const both = unitsOf(game, A, B);
    const { commands } = runFrom(game, both, [grab(A, 0, 0), move(50, 100, true), RELEASE]);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: both.ids, by: { x: 0, y: 100 } } },
    ]);
  });

  it("[drag.straight#unit-facing] a units drag of a skirmish unit follows the unit's facing", () => {
    const game = skirmishFacingApart();
    const { state } = run(game, grab(B, 50, 0), move(60, 130, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 0, y: 130 }, [B]: { x: 50, y: 130 } });
  });

  it("[drag.straight#stand] an Alt-dragged stand follows its own facing", () => {
    const game = skirmishFacingApart();
    const { commands } = run(game, altGrab(B, 50, 0), move(150, 30, true), RELEASE);

    expect(commands).toEqual([{ type: "stand.move", args: { standId: B, to: { x: 150, y: 0 } } }]);
  });

  it("[drag.straight#edge] stops on the line at the table edge rather than sliding along it", () => {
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
      snap: false,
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

const RECT_40: Base = { shape: "rect", width: 40, depth: 20 };
const D = "stand-D-0000000000000";
const E = "stand-E-0000000000000";

function snapMove(x: number, y: number): DragEvent {
  return { type: "move", point: { x, y }, shift: false, snap: true };
}

/** Where and how the stand is drawn during the drag. */
function drawnOf(game: GameState, state: DragState, id: string): DrawnStand {
  const stand = game.stands.find((candidate) => candidate.id === id);
  if (stand === undefined) {
    throw new Error(`missing stand ${id}`);
  }
  return drawnStand(state, stand, game);
}

/** How far, in mm along x or y, the listed stands are drawn from where `snap.*` expects them. */
function drawnOffBy(game: GameState, state: DragState, expected: Record<string, PlanePoint>) {
  return Math.max(
    ...Object.entries(expected).map(([id, { x, y }]) => {
      const { position } = drawnOf(game, state, id);
      return Math.max(Math.abs(position.x - x), Math.abs(position.y - y));
    }),
  );
}

/** `snap.contact#front`: 40 × 20 mm rect `A` at (0, 0) facing 0, `B` at `b` facing `facing`. */
function frontToFront(b: PlanePoint = { x: 0, y: 50 }, facing = 1800, ...more: Stand[]) {
  return tableWith(standAt(A, RECT_40, 0, 0), standAt(B, RECT_40, b.x, b.y, facing), ...more);
}

/** `snap.align#corner`: close-order `B` of three 40 × 20 mm stands, and `A` at (0, 200) facing 1800. */
function lineAndStand(): GameState {
  return tableWithUnits(
    {
      unit: unitOf("line-unit-0000000000", [B, C, D], { type: "close-order", files: 3 }),
      stands: [standAt(B, RECT_40, -40), standAt(C, RECT_40, 0), standAt(D, RECT_40, 40)],
    },
    { unit: unitOf("lone-unit-0000000000", [A]), stands: [standAt(A, RECT_40, 0, 200, 1800)] },
  );
}

describe("snapping into contact", () => {
  it("[snap.edges#regiment] a regiment snaps by its block's side", () => {
    const regiment = regimentOfSeven();
    const game = {
      ...regiment,
      stands: [...regiment.stands, standAt(B, SQUARE_25, 100)],
      units: [...regiment.units, unitOf("lone-unit-0000000000", [B])],
    };
    const { state } = run(game, grab(S1, 0, 0), snapMove(22, 0));

    expect(
      drawnOffBy(game, state, { [S1]: { x: 25, y: 0 }, [S3]: { x: 75, y: 0 } }),
    ).toBeLessThanOrEqual(0.1);
  });

  it("[snap.edges#round] round stands don't snap", () => {
    const game = tableWith(standAt(A, ROUND_25, 0, 0), standAt(B, RECT_40, 0, 50, 1800));
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 25));

    expect(drawnOffBy(game, state, { [A]: { x: 2, y: 25 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.contact#front] front to front, with no command applied", () => {
    const game = frontToFront();
    const { state, commands } = run(game, grab(A, 0, 0), snapMove(2, 27));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: 30 } })).toBeLessThanOrEqual(0.1);
    expect(drawnOf(game, state, A).facing).toBe(0);
    expect(game.stands[0]?.position).toEqual({ x: 0, y: 0 });
    expect(commands).toEqual([]);
  });

  it("[snap.contact#too-far] more than 5 mm away doesn't snap", () => {
    const game = frontToFront();
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 24));

    expect(drawnOffBy(game, state, { [A]: { x: 2, y: 24 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.contact#side] side by side", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, 200, 0));
    const { state } = run(game, grab(A, 200, 0), snapMove(43, 3));

    expect(drawnOffBy(game, state, { [A]: { x: 40, y: 0 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.contact#back] back to back", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, 0, -200, 1800));
    const { state } = run(game, grab(A, 0, -200), snapMove(2, -23));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: -20 } })).toBeLessThanOrEqual(0.1);
    expect(drawnOf(game, state, A).facing).toBe(1800);
  });
});

describe("squaring up and lining up", () => {
  it("[snap.contact#turn] a unit 3° off is squared up, touching but not overlapping", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1830);
    const { state } = run(game, grab(A, 0, 0), snapMove(1, 27));
    const drawn = drawnOf(game, state, A);
    const b = game.stands[1];
    const snappedA = { ...(game.stands[0] as Stand), ...drawn };

    expect(drawn.facing).toBe(30);
    expect(Math.abs(drawn.position.x + 1)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(drawn.position.y - 30)).toBeLessThanOrEqual(0.2);
    expect(b !== undefined && standsOverlap(snappedA, b)).toBe(false);
    expect(frontGap(snappedA)).toBeLessThanOrEqual(0.2);
  });

  it("[snap.contact#too-steep] more than 5° off doesn't snap", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1860);
    const { state } = run(game, grab(A, 0, 0), snapMove(0, 25));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: 25 } })).toBeLessThanOrEqual(0.1);
    expect(drawnOf(game, state, A).facing).toBe(0);
  });

  it("[snap.align#corner] corners flush with the end of a line", () => {
    const game = lineAndStand();
    const { state } = run(game, grab(A, 0, 200), snapMove(-37, 23));

    expect(drawnOffBy(game, state, { [A]: { x: -40, y: 20 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.align#centre] midpoints together", () => {
    const game = lineAndStand();
    const { state } = run(game, grab(A, 0, 200), snapMove(3, 23));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: 20 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.align#free] touching, with no slide", () => {
    const game = lineAndStand();
    const { state } = run(game, grab(A, 0, 200), snapMove(20, 23));

    expect(drawnOffBy(game, state, { [A]: { x: 20, y: 20 } })).toBeLessThanOrEqual(0.1);
  });
});

describe("choosing a snap", () => {
  it("[snap.choice#nearest] the nearer edge wins", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1800, standAt(C, RECT_40, 46, 27));
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 27));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: 30 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.choice#blocked] a snap onto another stand is skipped", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1800, standAt(D, ROUND_25, -32, 25));
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 27));

    expect(drawnOffBy(game, state, { [A]: { x: 2, y: 27 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.choice#group] another selected unit snaps for the group", () => {
    const game = frontToFront({ x: -100, y: 50 }, 1800, standAt(E, RECT_40, -100, 0));
    const { state } = runFrom(game, unitsOf(game, A, E), [grab(A, 0, 0), snapMove(2, 27)]);

    expect(
      drawnOffBy(game, state, { [E]: { x: -100, y: 30 }, [A]: { x: 0, y: 30 } }),
    ).toBeLessThanOrEqual(0.1);
  });

  it("[snap.choice#no-overlap] edges that don't share a stretch don't snap", () => {
    const game = frontToFront({ x: 100, y: 50 });
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 27));

    expect(drawnOffBy(game, state, { [A]: { x: 2, y: 27 } })).toBeLessThanOrEqual(0.1);
  });
});

function straightSnapMove(x: number, y: number): DragEvent {
  return { type: "move", point: { x, y }, shift: true, snap: true };
}

/** `snap.straight#column`: `B` at `b` facing `facing`, and `A` at (0, -100) facing 0, both 40 × 20 mm. */
function column(b: PlanePoint = { x: 0, y: 0 }, facing = 0): GameState {
  return tableWith(standAt(B, RECT_40, b.x, b.y, facing), standAt(A, RECT_40, 0, -100));
}

describe("snapping along a straight drag's line", () => {
  it("[snap.straight#side] closing up beside a unit", () => {
    const game = tableWith(standAt(B, RECT_40, 0, 0), standAt(A, RECT_40, -100, 0));
    const { state } = run(game, grab(A, -100, 0), straightSnapMove(-43, 3));

    expect(drawnOffBy(game, state, { [A]: { x: -40, y: 0 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.straight#column] closing up behind a unit", () => {
    const game = column();
    const { state } = run(game, grab(A, 0, -100), straightSnapMove(3, -23));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: -20 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.straight#no-slide] no sideways slide", () => {
    const game = column({ x: 2, y: 0 });
    const { state } = run(game, grab(A, 0, -100), straightSnapMove(3, -23));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: -20 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.straight#no-turn] no turn", () => {
    const game = column({ x: 0, y: 0 }, 30);
    const { state } = run(game, grab(A, 0, -100), straightSnapMove(3, -23));

    expect(drawnOffBy(game, state, { [A]: { x: 0, y: -23 } })).toBeLessThanOrEqual(0.1);
    expect(drawnOf(game, state, A).facing).toBe(0);
  });

  it("[snap.straight#column] releasing Shift snaps freely again, pressing it snaps along the line", () => {
    const game = column({ x: 2, y: 0 });
    const free = run(game, grab(A, 0, -100), straightSnapMove(3, -23), snapMove(3, -23));
    const straight = run(game, grab(A, 0, -100), snapMove(3, -23), straightSnapMove(3, -23));

    expect(drawnOffBy(game, free.state, { [A]: { x: 2, y: -20 } })).toBeLessThanOrEqual(0.1);
    expect(drawnOffBy(game, straight.state, { [A]: { x: 0, y: -20 } })).toBeLessThanOrEqual(0.1);
  });
});

describe("dragging sideways", () => {
  it("[drag.sideways#right] Shift drags straight to the right with one units.move", () => {
    const game = newGame();
    const drawn = run(game, press(0, 0), move(200, 40, true));
    const { commands } = run(game, press(0, 0), move(200, 40, true), RELEASE);

    expect(drawnOf(game, drawn.state, STAND_ID).position).toEqual({ x: 200, y: 0 });
    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 200, y: 0 } } },
    ]);
  });

  it("[drag.sideways#turned] the line across a turned facing", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0, 0, 450));
    const { state } = run(game, grab(A, 0, 0), move(100, -80, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 90, y: -90 } });
  });

  it("[drag.sideways#tie] an even split keeps to the facing line", () => {
    const game = newGame();
    const { state } = run(game, press(0, 0), move(100, 100, true));

    expect(drawnOf(game, state, STAND_ID).position).toEqual({ x: 0, y: 100 });
  });

  it("[drag.sideways#tie] an even split across a turned facing keeps to the facing line", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0, 0, 450));
    const { state } = run(game, grab(A, 0, 0), move(100, 0, true));

    expect(drawnAll(game, state)).toEqual({ [A]: { x: 50, y: 50 } });
  });

  it("[drag.sideways#switch] the line follows the pointer within one drag", () => {
    const game = newGame();
    const ahead = run(game, press(0, 0), move(40, 200, true));
    const side = run(game, press(0, 0), move(40, 200, true), move(200, 40, true));

    expect(drawnOf(game, ahead.state, STAND_ID).position).toEqual({ x: 0, y: 200 });
    expect(drawnOf(game, side.state, STAND_ID).position).toEqual({ x: 200, y: 0 });
    expect(side.commands).toEqual([]);
  });

  it("[drag.sideways#stand] an Alt-dragged stand steps across its own facing", () => {
    const game = skirmishFacingApart();
    const { commands } = run(game, altGrab(B, 50, 0), move(70, -100, true), RELEASE);

    expect(commands).toEqual([
      { type: "stand.move", args: { standId: B, to: { x: 50, y: -100 } } },
    ]);
  });
});

describe("drags that don't snap", () => {
  it("with snap off, the drag is drawn where drag.contact leaves it", () => {
    const game = frontToFront();
    const snapped = run(game, grab(A, 0, 0), snapMove(2, 27));
    const { state } = run(game, grab(A, 0, 0), snapMove(2, 27), move(2, 27));

    expect(snapped.state).toMatchObject({ snap: { by: { x: 0, y: 30 } } });
    expect(state).not.toHaveProperty("snap");
    expect(drawnOffBy(game, state, { [A]: { x: 2, y: 27 } })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.skip#alt] an Alt-drag of a stand never snaps: one stand.move to (2, 27)", () => {
    const game = frontToFront();
    const { state, commands } = run(game, altGrab(A, 0, 0), snapMove(2, 27), RELEASE);

    expect(commands).toEqual([{ type: "stand.move", args: { standId: A, to: { x: 2, y: 27 } } }]);
    expect(state).toEqual(IDLE_DRAG);
  });

  it("a swap or held drag never snaps", () => {
    const game = regimentAndLoneStand();
    const swap = run(game, altGrab(S1, 0, 0), snapMove(170, 0));
    const held = runFrom(game, { kind: "stands", ids: [S1, A] }, [
      altGrab(S1, 0, 0),
      snapMove(170, 0),
    ]);

    expect(swap.state).not.toHaveProperty("snap");
    expect(held.state).not.toHaveProperty("snap");
  });
});

/** How far `A`'s front edge is from `B`'s front edge line in `snap.contact#turn`. */
function frontGap(a: Stand): number {
  const corners = footprint(a);
  const front = corners.kind === "polygon" ? corners.points.slice(2) : [];
  const n = { x: sinF(1830), y: cosF(1830) };
  const bFront = { x: 10 * n.x, y: 50 + 10 * n.y };
  return Math.max(...front.map((p) => (p.x - bFront.x) * n.x + (p.y - bFront.y) * n.y));
}

/** The game after applying the commands. */
function gameAfter(game: GameState, commands: Command[]): GameState {
  return commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
}

function standIn(game: GameState, id: string): Stand {
  const stand = game.stands.find((candidate) => candidate.id === id);
  if (stand === undefined) {
    throw new Error(`missing stand ${id}`);
  }
  return stand;
}

describe("releasing a snapped drag", () => {
  it("[snap.release#move] one units.move by (0, 30) without turn leaves A at (0, 30) facing 0", () => {
    const game = frontToFront();
    const { commands } = run(game, grab(A, 0, 0), snapMove(2, 27), RELEASE);
    const after = standIn(gameAfter(game, commands), A);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [game.units[0]?.id], by: { x: 0, y: 30 } } },
    ]);
    expect(after.position).toEqual({ x: 0, y: 30 });
    expect(after.facing).toBe(0);
  });

  it("[snap.release#turn] one units.move turning by 30 leaves A where it was drawn", () => {
    const game = frontToFront({ x: 0, y: 50 }, 1830);
    const dragged = run(game, grab(A, 0, 0), snapMove(1, 27));
    const { commands } = run(game, grab(A, 0, 0), snapMove(1, 27), RELEASE);
    const after = gameAfter(game, commands);
    const a = standIn(after, A);

    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({
      type: "units.move",
      args: { unitIds: [game.units[0]?.id], turn: { by: 30 } },
    });
    expect(a.facing).toBe(30);
    expect(Math.abs(a.position.x + 1)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(a.position.y - 30)).toBeLessThanOrEqual(0.2);
    expect({ position: a.position, facing: a.facing }).toEqual(drawnOf(game, dragged.state, A));
    expect(standsOverlap(a, standIn(after, B))).toBe(false);
  });

  it("[snap.release#group] one units.move names both selected units, by (0, 30)", () => {
    const game = frontToFront({ x: -100, y: 50 }, 1800, standAt(E, RECT_40, -100, 0));
    const selection = unitsOf(game, A, E);
    const { commands } = runFrom(game, selection, [grab(A, 0, 0), snapMove(2, 27), RELEASE]);
    const after = gameAfter(game, commands);

    expect(commands).toEqual([
      {
        type: "units.move",
        args: { unitIds: selection.kind === "units" ? selection.ids : [], by: { x: 0, y: 30 } },
      },
    ]);
    expect(standIn(after, A).position).toEqual({ x: 0, y: 30 });
    expect(standIn(after, E).position).toEqual({ x: -100, y: 30 });
  });

  it("a group dragged back to its start still applies the snap drawn there", () => {
    const game = frontToFront({ x: 0, y: 23 });
    const { commands } = run(game, grab(A, 0, 0), snapMove(0, -50), snapMove(0, 0), RELEASE);

    expect(commands).toEqual([
      { type: "units.move", args: { unitIds: [game.units[0]?.id], by: { x: 0, y: 3 } } },
    ]);
  });

  it("a unit already touching, dragged away and back to its start, applies nothing", () => {
    const game = frontToFront({ x: 0, y: 20 });
    const { commands } = run(game, grab(A, 0, 0), snapMove(0, -50), snapMove(0, 0), RELEASE);

    expect(commands).toEqual([]);
  });
});
