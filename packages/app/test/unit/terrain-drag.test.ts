import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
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

function moveTo(x: number, y: number, snap = true): TerrainDragEvent {
  return { type: "move", point: { x: x + 3, y: y + 4 }, snap };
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
    const [, moved] = run(
      [press(A), { type: "move", point: { x: 103.4, y: 53.6 }, snap: true }],
      [A],
    );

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

const TRIUMPH_TABLE = { width: 960, depth: 640, mat: "grass" } as const;

function marsh(
  id: string,
  position: { x: number; y: number },
  facing: number,
  outline: AreaSize["outline"] = "half-oval",
): TerrainPiece {
  const size = { type: "area", outline, width: 240, depth: 100 } as const;
  return { id, kind: "marsh", position, facing, size };
}

function triumph(...terrain: TerrainPiece[]): GameState {
  return { ...tableWith(), game: "triumph", table: TRIUMPH_TABLE, terrain };
}

/** The `terrain.move` offset a press on the first piece, moves by the offsets and a release give. */
function dragBy(state: GameState, offsets: [number, number][], snap = true) {
  const ids = state.terrain.map(({ id }) => id);
  const moves = offsets.map(([x, y]) => moveTo(x, y, snap));
  const [first] = ids;
  const command = run([press(first ?? A), ...moves, { type: "release" }], ids, state).at(
    -1,
  )?.command;
  return command?.type === "terrain.move" ? command.args.by : undefined;
}

describe("reduceTerrainDrag on a table edge", () => {
  const onLeftEdge = () => triumph(marsh(A, { x: -430, y: 0 }, 900));

  it("[terrain-drag.edge#snap] dragged by (8, 60), then by (11, 0), it moves by (0, 60), then by (11, 0)", () => {
    const state = onLeftEdge();
    const first = dragBy(state, [[8, 60]]);
    expect(first).toEqual({ x: 0, y: 60 });

    const moved = applyCommand(state, {
      type: "terrain.move",
      args: { terrainIds: [A], by: first ?? { x: 0, y: 0 } },
    });
    expect(moved.ok && dragBy(moved.state, [[11, 0]])).toEqual({ x: 11, y: 0 });
  });

  it("[terrain-drag.edge#snap] the preview stays on the edge along it and leaves it past 10 mm", () => {
    const results = run(
      [press(A), moveTo(10, 30), moveTo(-10, 90), moveTo(11, 120), moveTo(-11, 150)],
      [A],
      onLeftEdge(),
    );

    expect(results.slice(1).map(({ state }) => state.kind === "dragging" && state.offset)).toEqual([
      { x: 0, y: 30 },
      { x: 0, y: 90 },
      { x: 11, y: 120 },
      { x: -11, y: 150 },
    ]);
  });

  it("[terrain-drag.edge#snap] a piece dragged back to within 10 mm of its edge snaps onto it", () => {
    const off = triumph(marsh(A, { x: -415, y: 0 }, 900));

    expect(dragBy(off, [[-5, 20]])).toEqual({ x: -15, y: 20 });
  });

  it("[terrain-drag.edge#snap] the near, far and right edges snap on their own axis", () => {
    expect(dragBy(triumph(marsh(A, { x: 0, y: -262 }, 0)), [[40, 0]])).toEqual({ x: 40, y: -8 });
    expect(dragBy(triumph(marsh(A, { x: 0, y: 262 }, 1800)), [[40, 0]])).toEqual({ x: 40, y: 8 });
    expect(dragBy(triumph(marsh(A, { x: 422, y: 0 }, 2700)), [[0, 40]])).toEqual({ x: 8, y: 40 });
  });

  it("[terrain-drag.edge#snap] a dragged edge piece that lands on its line applies nothing", () => {
    expect(dragBy(onLeftEdge(), [[6, 0]])).toBeUndefined();
  });

  it("[terrain-drag.edge#off] with snapping off it moves by (8, 60)", () => {
    expect(dragBy(onLeftEdge(), [[8, 60]], false)).toEqual({ x: 8, y: 60 });
  });

  it("[terrain-drag.edge#off] pieces without a flat side, at another facing, or dragged together move as before", () => {
    const oval = triumph(marsh(A, { x: -430, y: 0 }, 900, "oval"));
    const turned = triumph(marsh(A, { x: -430, y: 0 }, 450));
    const facingFar = triumph(marsh(A, { x: -430, y: 0 }, 1800));
    const together = triumph(marsh(A, { x: -430, y: 0 }, 900), house(B, 0));

    for (const state of [oval, turned, facingFar, together]) {
      expect(dragBy(state, [[8, 60]])).toEqual({ x: 8, y: 60 });
    }
  });
});
