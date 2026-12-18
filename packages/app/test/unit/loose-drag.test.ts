import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import {
  IDLE_LOOSE_DRAG,
  type LooseDragEvent,
  type LooseDragResult,
  type LooseDragState,
  previewedTokens,
  reduceLooseDrag,
} from "#/logic/loose-drag.ts";
import { NOTHING_SELECTED, reduceSelection, type Selection } from "#/logic/selection.ts";

const O = "L1ooseXq8_Pw3rTz-k7L5";
const X = "B1astXXq8_Pw3rTz-k7L5";

/** The game of `loose.select#click`: `O` at (200, 0) and `X` at (-200, 0). */
function game(): GameState {
  return {
    ...createNewGame(),
    looseTokens: [
      { id: O, kind: "objective", position: { x: 200, y: 0 } },
      { id: X, kind: "blast", position: { x: -200, y: 0 } },
    ],
  };
}

const loose = (...ids: string[]): Selection => ({ kind: "loose", ids });

/** Runs the events in order from idle, returning every result. */
function run(events: LooseDragEvent[], selection: Selection, state = game()): LooseDragResult[] {
  let current: LooseDragState = IDLE_LOOSE_DRAG;
  return events.map((event) => {
    const result = reduceLooseDrag(current, event, state, selection);
    current = result.state;
    return result;
  });
}

/** A press on `id`'s centre, moved by (3.2, -1.4) mm off it as a real pointer is. */
function pressOn(id: string, shift = false): LooseDragEvent {
  const at = game().looseTokens?.find((token) => token.id === id)?.position ?? { x: 0, y: 0 };
  return { type: "press", looseId: id, point: { x: at.x + 3.2, y: at.y - 1.4 }, shift };
}

function moveBy(x: number, y: number): LooseDragEvent {
  return { type: "move", point: { x: -200 + 3.2 + x, y: -1.4 + y } };
}

function positionsAfter(command: LooseDragResult["command"]) {
  if (command === undefined) {
    throw new Error("No command");
  }
  const result = applyCommand(game(), command);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.state.looseTokens?.map(({ id, position }) => ({ id, position }));
}

describe("reduceLooseDrag", () => {
  it("[loose.drag#move] dragging the unselected X by (100, 100) selects only it and moves it once", () => {
    const units: Selection = { kind: "units", ids: ["unit-A"] };
    const results = run(
      [pressOn(X), moveBy(40.4, 39.6), moveBy(100.3, 99.8), { type: "release" }],
      units,
    );

    expect(results.map(({ select }) => select)).toEqual([
      undefined,
      { type: "grabbed", hit: { looseId: X }, shift: false, alt: false },
      undefined,
      undefined,
    ]);
    const command = results.at(-1)?.command;
    expect(command).toEqual({
      type: "loose.move",
      args: { tokenIds: [X], by: { x: 100, y: 100 } },
    });
    expect(positionsAfter(command)).toEqual([
      { id: O, position: { x: 200, y: 0 } },
      { id: X, position: { x: -100, y: 100 } },
    ]);
    const grabbed = results[1]?.select;
    expect(grabbed === undefined ? units : reduceSelection(units, grabbed)).toEqual(loose(X));
  });

  it("[loose.drag#move] Shift adds the pressed token to the selection", () => {
    const results = run([pressOn(X, true), moveBy(50, 0), { type: "release" }], loose(O));

    const select = results[1]?.select;
    expect(select === undefined ? null : reduceSelection(loose(O), select)).toEqual(loose(O, X));
    expect(results.at(-1)?.command).toEqual({
      type: "loose.move",
      args: { tokenIds: [O, X], by: { x: 50, y: 0 } },
    });
  });

  it("[loose.drag#two] dragging X with O and X selected moves both by (200, 0) in one command", () => {
    const results = run(
      [pressOn(X), moveBy(120, 0), moveBy(200, 0), { type: "release" }],
      loose(O, X),
    );

    expect(results.every(({ select }) => select === undefined)).toBe(true);
    const command = results.at(-1)?.command;
    expect(command).toEqual({
      type: "loose.move",
      args: { tokenIds: [O, X], by: { x: 200, y: 0 } },
    });
    expect(positionsAfter(command)).toEqual([
      { id: O, position: { x: 400, y: 0 } },
      { id: X, position: { x: 0, y: 0 } },
    ]);
  });

  it("[loose.drag#two] the preview is where the command puts the tokens, clamped to the table", () => {
    const [, moved] = run([pressOn(X), moveBy(2000, 0)], loose(O, X));
    const state = moved?.state ?? IDLE_LOOSE_DRAG;
    const { width } = game().table;
    const eastmost = Math.floor(width / 2) - 200;

    expect(state.kind === "dragging" ? state.offset : null).toEqual({ x: eastmost, y: 0 });
    expect(previewedTokens(state, game()).map(({ position }) => position)).toEqual([
      { x: 200 + eastmost, y: 0 },
      { x: -200 + eastmost, y: 0 },
    ]);
  });

  it("[loose.drag#escape] Escape cancels: no command and nothing previewed", () => {
    const results = run([pressOn(X), moveBy(100, 0), { type: "cancel" }], loose(X));

    expect(results.every(({ command }) => command === undefined)).toBe(true);
    expect(results.at(-1)?.state).toBe(IDLE_LOOSE_DRAG);
    expect(previewedTokens(IDLE_LOOSE_DRAG, game())).toEqual([]);
  });

  it("[loose.drag#escape] a release without movement applies nothing and selects nothing itself", () => {
    const results = run([pressOn(X), moveBy(0.2, -0.3), { type: "release" }], NOTHING_SELECTED);

    expect(results.map(({ command, select }) => [command, select])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });

  it("a press on a token the game no longer has starts no drag", () => {
    const [pressed] = run([{ ...pressOn(X), looseId: "gone" } as LooseDragEvent], NOTHING_SELECTED);

    expect(pressed?.state).toBe(IDLE_LOOSE_DRAG);
  });
});
