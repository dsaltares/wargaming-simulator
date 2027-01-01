import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  IDLE_PIECE_TURN,
  type PieceTurnEvent,
  type PieceTurnResult,
  type PieceTurnState,
  pieceHandlePose,
  pieceTurnForKey,
  reducePieceTurn,
  turnedPiece,
} from "#/logic/terrain-turn.ts";

const A = "piece-A-000000000000";
const B = "piece-B-000000000000";

function house(id: string, x = 0, y = 0, facing = 0): TerrainPiece {
  return { id, kind: "house", position: { x, y }, facing, size: { type: "model" } };
}

function road(id: string): TerrainPiece {
  const points = [
    { x: 0, y: 0 },
    { x: 0, y: 100 },
  ];
  return {
    id,
    kind: "road",
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "path", width: 50, points },
  };
}

function game(...terrain: TerrainPiece[]): GameState {
  return { ...tableWith(), terrain };
}

function run(events: PieceTurnEvent[], state: GameState): PieceTurnResult[] {
  let current: PieceTurnState = IDLE_PIECE_TURN;
  return events.map((event) => {
    const result = reducePieceTurn(current, event, state);
    current = result.state;
    return result;
  });
}

function offFrom({ x, y }: { x: number; y: number }, ex: number, ey: number): number {
  return Math.hypot(x - ex, y - ey);
}

describe("the rotate handle of a terrain piece", () => {
  it("[terrain-turn.handle#house] a house at (0, 0) facing 0 has its handle at (0, 66)", () => {
    const pose = pieceHandlePose(IDLE_PIECE_TURN, house(A));

    expect(offFrom(pose.centre, 0, 66)).toBeLessThanOrEqual(0.5);
    expect(pose.facing).toBe(0);
  });

  it("[terrain-turn.handle] a house facing east has its handle 66 mm east of its position", () => {
    const pose = pieceHandlePose(IDLE_PIECE_TURN, house(A, 100, 50, 900));

    expect(offFrom(pose.centre, 166, 50)).toBeLessThanOrEqual(0.5);
  });

  it("[terrain-turn.handle] a road's handle lies beyond its far end and half its width", () => {
    const pose = pieceHandlePose(IDLE_PIECE_TURN, road(A));

    expect(offFrom(pose.centre, 0, 140)).toBeLessThanOrEqual(0.5);
  });

  it("[terrain-turn.handle] during a turn the handle follows the drawn facing", () => {
    const turning: PieceTurnState = { kind: "turning", pieceId: A, start: 0, facing: 900 };

    expect(offFrom(pieceHandlePose(turning, house(A)).centre, 66, 0)).toBeLessThanOrEqual(0.5);
  });

  it("[terrain-turn.handle] only a single selected piece is turned", () => {
    const state = game(house(A), house(B, 200));

    expect(turnedPiece([A], state)?.id).toBe(A);
    expect(turnedPiece([A, B], state)).toBeNull();
    expect(turnedPiece([], state)).toBeNull();
    expect(turnedPiece(["gone-000000000000000"], state)).toBeNull();
  });

  it("[terrain-turn.handle] dragging toward (100, 0) and releasing applies one terrain.rotate to 900", () => {
    const results = run(
      [
        { type: "press", pieceId: A },
        { type: "move", point: { x: 50, y: 50 }, shift: false },
        { type: "move", point: { x: 100, y: 0 }, shift: false },
        { type: "release" },
      ],
      game(house(A)),
    );

    expect(results.map(({ command }) => command)).toEqual([
      undefined,
      undefined,
      undefined,
      { type: "terrain.rotate", args: { terrainId: A, facing: 900 } },
    ]);
    expect(results[2]?.state).toEqual({ kind: "turning", pieceId: A, start: 0, facing: 900 });
    expect(results[3]?.state).toEqual(IDLE_PIECE_TURN);
  });

  it("[terrain-turn.handle] Shift snaps the facing to 15°", () => {
    const [, moved] = run(
      [
        { type: "press", pieceId: A },
        { type: "move", point: { x: 100, y: 90 }, shift: true },
      ],
      game(house(A)),
    );

    expect(moved?.state).toMatchObject({ facing: 450 });
  });

  it("[terrain-turn.handle] a cancel, or a release where the turn started, applies nothing", () => {
    const state = game(house(A));
    const cancelled = run(
      [
        { type: "press", pieceId: A },
        { type: "move", point: { x: 100, y: 0 }, shift: false },
        { type: "cancel" },
      ],
      state,
    );
    const back = run(
      [
        { type: "press", pieceId: A },
        { type: "move", point: { x: 100, y: 0 }, shift: false },
        { type: "move", point: { x: 0, y: 100 }, shift: false },
        { type: "release" },
      ],
      state,
    );

    expect([...cancelled, ...back].every(({ command }) => command === undefined)).toBe(true);
  });
});

describe("Q and E on a terrain piece", () => {
  it("[terrain-turn.keys#steps] E, Q, Q and Shift+E turn to 150, 0, 3450 and 3460", () => {
    let piece = house(A);
    const facings: number[] = [];

    for (const key of [
      { code: "KeyE", shift: false },
      { code: "KeyQ", shift: false },
      { code: "KeyQ", shift: false },
      { code: "KeyE", shift: true },
    ]) {
      const command = pieceTurnForKey(key, piece);
      if (command?.type !== "terrain.rotate") {
        throw new Error("no terrain.rotate");
      }
      piece = { ...piece, facing: command.args.facing };
      facings.push(piece.facing);
    }

    expect(facings).toEqual([150, 0, 3450, 3460]);
  });

  it("[terrain-turn.keys] other keys, or no piece, give no command", () => {
    expect(pieceTurnForKey({ code: "KeyW", shift: false }, house(A))).toBeNull();
    expect(pieceTurnForKey({ code: "KeyE", shift: false }, null)).toBeNull();
    const two = game(house(A), house(B, 250));
    for (const selection of [[], [A, B]]) {
      const piece = turnedPiece(selection, two);
      expect(pieceTurnForKey({ code: "KeyE", shift: false }, piece)).toBeNull();
    }
  });
});
