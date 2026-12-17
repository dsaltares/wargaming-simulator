import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  IDLE_TERRAIN_DRAG,
  reduceTerrainDrag,
  type TerrainDragEvent,
  type TerrainDragResult,
  type TerrainDragState,
} from "#/logic/terrain-drag.ts";
import type { TerrainSelection } from "#/logic/terrain-selection.ts";

const A = "piece-A-000000000000";
const B = "piece-B-000000000000";
const C = "piece-C-000000000000";

function house(id: string, x: number, y = 0): TerrainPiece {
  return { id, kind: "house", position: { x, y }, facing: 0, size: { type: "model" } };
}

function game(): GameState {
  return { ...tableWith(), terrain: [house(A, 0), house(B, 200), house(C, -300)] };
}

/** Runs the events in order from idle, returning every result. */
function run(
  events: TerrainDragEvent[],
  selection: TerrainSelection,
  state: GameState = game(),
): TerrainDragResult[] {
  let current: TerrainDragState = IDLE_TERRAIN_DRAG;
  return events.map((event) => {
    const result = reduceTerrainDrag(current, event, state, selection);
    current = result.state;
    return result;
  });
}

function press(pieceId: string, shift = false): TerrainDragEvent {
  return { type: "press", pieceId, point: { x: 3, y: 4 }, shift };
}

function moveTo(x: number, y: number): TerrainDragEvent {
  return { type: "move", point: { x: x + 3, y: y + 4 } };
}

describe("reduceTerrainDrag", () => {
  it("[terrain-drag.move#two] dragging A with A and B selected gives one terrain.move by (100, 50)", () => {
    const results = run([press(A), moveTo(40, 10), moveTo(100, 50), { type: "release" }], [A, B]);

    expect(results.map(({ command }) => command)).toEqual([
      undefined,
      undefined,
      undefined,
      { type: "terrain.move", args: { terrainIds: [A, B], by: { x: 100, y: 50 } } },
    ]);
    expect(results.every(({ select }) => select === undefined)).toBe(true);
    expect(results.at(-1)?.state).toBe(IDLE_TERRAIN_DRAG);
  });

  it("[terrain-drag.move#two] the offset is rounded to whole mm from the grab point", () => {
    const [, moved] = run([press(A), { type: "move", point: { x: 103.4, y: 53.6 } }], [A]);

    expect(moved?.state).toMatchObject({ kind: "dragging", offset: { x: 100, y: 50 } });
  });

  it("[terrain-drag.move#two] pressing an unselected piece drags only it, selected on the first move", () => {
    const [pressed, moved, again, released] = run(
      [press(C), moveTo(10, 0), moveTo(20, 0), { type: "release" }],
      [A, B],
    );

    expect(pressed?.select).toBeUndefined();
    expect(moved?.select).toEqual([C]);
    expect(again?.select).toBeUndefined();
    expect(released?.command).toEqual({
      type: "terrain.move",
      args: { terrainIds: [C], by: { x: 20, y: 0 } },
    });
  });

  it("[terrain-drag.move#two] Shift+press on an unselected piece adds it to the dragged pieces", () => {
    const [, moved, released] = run([press(C, true), moveTo(10, 0), { type: "release" }], [A]);

    expect(moved?.select).toEqual([A, C]);
    expect(released?.command).toEqual({
      type: "terrain.move",
      args: { terrainIds: [A, C], by: { x: 10, y: 0 } },
    });
  });

  it("[terrain-drag.move#two] the preview is held on the table exactly as terrain.move holds it", () => {
    const state = game();
    const results = run([press(B), moveTo(5000, -5000), { type: "release" }], [A, B], state);
    const command = results.at(-1)?.command;

    expect(results[1]?.state).toMatchObject({ offset: { x: 714, y: -609 } });
    expect(command).toEqual({
      type: "terrain.move",
      args: { terrainIds: [A, B], by: { x: 714, y: -609 } },
    });
    const moved = command === undefined ? undefined : applyCommand(state, command);
    expect(moved?.ok && moved.state.terrain.map(({ position }) => position)).toEqual([
      { x: 714, y: -609 },
      { x: 914, y: -609 },
      { x: -300, y: 0 },
    ]);
  });

  it("[terrain-drag.move#escape] Escape cancels: the release afterwards applies nothing", () => {
    const results = run([press(A), moveTo(100, 0), { type: "cancel" }, { type: "release" }], [A]);

    expect(results[2]?.state).toBe(IDLE_TERRAIN_DRAG);
    expect(results.some(({ command }) => command !== undefined)).toBe(false);
  });

  it("[terrain-drag.move#escape] a drag back to where it started applies nothing", () => {
    const results = run([press(A), moveTo(100, 0), moveTo(0, 0), { type: "release" }], [A]);

    expect(results.at(-1)).toEqual({ state: IDLE_TERRAIN_DRAG });
  });

  it("[terrain-drag.move#escape] a press and release without moving neither selects nor moves", () => {
    const results = run([press(C), { type: "release" }], [A]);

    expect(results.map(({ select, command }) => ({ select, command }))).toEqual([
      { select: undefined, command: undefined },
      { select: undefined, command: undefined },
    ]);
  });

  it("[terrain-drag.move#two] a press on a piece the game doesn't hold starts nothing", () => {
    const [pressed] = run([press("gone-0000000000000000")], []);

    expect(pressed?.state).toBe(IDLE_TERRAIN_DRAG);
  });

  it("[terrain-drag.move#two] the drag ends when a dragged piece leaves the game", () => {
    let state = reduceTerrainDrag(IDLE_TERRAIN_DRAG, press(A), game(), [A]).state;
    const without = { ...game(), terrain: [house(B, 200)] };
    state = reduceTerrainDrag(state, moveTo(10, 0), without, [A]).state;

    expect(state).toBe(IDLE_TERRAIN_DRAG);
  });
});
