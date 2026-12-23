import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import type { Resize } from "#/commands/terrain-resize.ts";
import { createGameStore } from "#/game-store.ts";
import type { GameState } from "#/model/game-state.ts";
import { clampTableOffset, tableMoveRange } from "#/model/table-offset.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import { terrainFootprint } from "#/model/terrain-footprint.ts";
import { createEmptyGame } from "#/new-game.ts";
import {
  NEW_GAME_STAND_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  unitId,
  unitOf,
} from "./fixtures.ts";

const A = "TerrainAXXXXXXXXXXXXX";
const B = "TerrainBXXXXXXXXXXXXX";
const C = "TerrainCXXXXXXXXXXXXX";
const H = "TerrainHXXXXXXXXXXXXX";
const W = "TerrainWXXXXXXXXXXXXX";
const RIVER_JSON =
  '{"id":"R1verXq8_Pw3rTz-k7Ld5","kind":"river","position":{"x":0,"y":0},"facing":0,"size":{"type":"path","width":102,"points":[{"x":-600,"y":-100},{"x":0,"y":50},{"x":600,"y":-20}]}}';

function hill(id: string, x = 0, y = 0): TerrainPiece {
  return {
    id,
    kind: "hill",
    position: { x, y },
    facing: 0,
    size: { type: "area", outline: "oval", width: 305, depth: 203, height: 38 },
  };
}

function wood(id: string, x = 0, y = 0): TerrainPiece {
  return {
    id,
    kind: "wood",
    position: { x, y },
    facing: 0,
    size: { type: "area", outline: "oval", width: 254, depth: 203 },
  };
}

function house(id: string, x = 0, y = 0, facing = 0): TerrainPiece {
  return { id, kind: "house", position: { x, y }, facing, size: { type: "model" } };
}

function river(): TerrainPiece {
  const decoded = decodeJson(
    CommandSchema,
    `{"type":"terrain.add","args":{"piece":${RIVER_JSON}}}`,
  );
  if (!decoded.ok || decoded.value.type !== "terrain.add") {
    throw new Error("expected the river to decode");
  }
  return decoded.value.args.piece;
}

function withTerrain(...terrain: TerrainPiece[]): GameState {
  return { ...newGame(), terrain };
}

const add = (piece: TerrainPiece): Command => ({ type: "terrain.add", args: { piece } });
const move = (terrainIds: string[], x: number, y: number): Command => ({
  type: "terrain.move",
  args: { terrainIds, by: { x, y } },
});
const rotate = (terrainId: string, facing: number): Command => ({
  type: "terrain.rotate",
  args: { terrainId, facing },
});
const resize = (terrainId: string, size: Resize): Command => ({
  type: "terrain.resize",
  args: { terrainId, size },
});
const remove = (...terrainIds: string[]): Command => ({
  type: "terrain.remove",
  args: { terrainIds },
});
const set = (...pieces: TerrainPiece[]): Command => ({ type: "terrain.set", args: { pieces } });

function pieceIn(state: GameState, id: string): TerrainPiece | undefined {
  return state.terrain.find((piece) => piece.id === id);
}

describe("terrain.add", () => {
  it("[terrain.add#append] appends a wood then a house, leaving stands and units alone", () => {
    const s0 = newGame();

    const s1 = okState(applyCommand(s0, add(wood(W))));
    const s2 = okState(applyCommand(s1, add(house(H, 200))));

    expect(s2.terrain.map(({ id }) => id)).toEqual([W, H]);
    expect(s2.stands).toBe(s0.stands);
    expect(s2.units).toBe(s0.units);
  });

  it("[terrain.add#errors] fails with duplicate-id and off-table, keeping only W", () => {
    const s0 = withTerrain(wood(W));

    expect(rejectedCode(s0, add(house(W, 100)))).toBe("duplicate-id");
    expect(rejectedCode(s0, add(house(H, 915)))).toBe("off-table");
    expect(s0.terrain.map(({ id }) => id)).toEqual([W]);
  });

  it("fails with duplicate-id for a stand's or a unit's ID", () => {
    const s0 = newGame();

    expect(rejectedCode(s0, add(wood(NEW_GAME_STAND_ID)))).toBe("duplicate-id");
    expect(rejectedCode(s0, add(wood(s0.units[0]?.id ?? "")))).toBe("duplicate-id");
  });

  it("fails with off-table past the north and south edges", () => {
    expect(rejectedCode(newGame(), add(wood(W, 0, 610)))).toBe("off-table");
    expect(rejectedCode(newGame(), add(wood(W, 0, -610)))).toBe("off-table");
  });

  it("re-checks a piece built in code", () => {
    const s0 = newGame();

    expect(rejectedCode(s0, add(wood(W, 0.5, 0)))).toBe("invalid-position");
    expect(rejectedCode(s0, add(wood(W, Number.NaN, 0)))).toBe("invalid-position");
    expect(rejectedCode(s0, add({ ...wood(W), facing: 3600 }))).toBe("invalid-facing");
    expect(rejectedCode(s0, add({ ...hill(H), size: { ...wood(W).size } }))).toBe("invalid-size");
  });
});

describe("terrain.on-table", () => {
  it("[terrain.on-table#edge] adds a hill with its position on the east edge", () => {
    const s1 = okState(applyCommand(newGame(), add(hill(H, 914, 0))));

    expect(pieceIn(s1, H)?.position).toEqual({ x: 914, y: 0 });
  });
});

describe("terrain.move", () => {
  it("[terrain.move#clamped] cuts x toward 0 so A stays on the east edge", () => {
    const s0 = withTerrain(wood(A, 800, 0), house(B, 0, 100));

    const s1 = okState(applyCommand(s0, move([A, B], 200, -50)));

    expect(pieceIn(s1, A)?.position).toEqual({ x: 914, y: -50 });
    expect(pieceIn(s1, B)?.position).toEqual({ x: 114, y: 50 });
  });

  it("[terrain.move#errors] fails on [], [A, A] and [A, C], leaving A where it was", () => {
    const s0 = withTerrain(wood(A));

    expect(rejectedCode(s0, move([], 10, 0))).toBe("invalid-terrain-list");
    expect(rejectedCode(s0, move([A, A], 10, 0))).toBe("invalid-terrain-list");
    expect(rejectedCode(s0, move([A, C], 10, 0))).toBe("terrain-not-found");
    expect(pieceIn(s0, A)?.position).toEqual({ x: 0, y: 0 });
  });

  it("clamps each axis against the west and south edges", () => {
    const s0 = withTerrain(wood(A, -900, -600));

    const s1 = okState(applyCommand(s0, move([A], -100, -100)));

    expect(pieceIn(s1, A)?.position).toEqual({ x: -914, y: -609 });
  });

  it("leaves unlisted pieces and their order alone", () => {
    const s0 = withTerrain(wood(A), house(B), wood(C));

    const s1 = okState(applyCommand(s0, move([C, A], 5, 5)));

    expect(s1.terrain.map(({ id }) => id)).toEqual([A, B, C]);
    expect(s1.terrain[1]).toBe(s0.terrain[1]);
  });

  it("fails with invalid-position for a non-integer offset built in code", () => {
    expect(rejectedCode(withTerrain(wood(A)), move([A], Number.NaN, 0))).toBe("invalid-position");
  });

  it("exports the offset range the drag preview reuses", () => {
    const { table } = newGame();
    const points = [wood(A, 800, 0), house(B, 0, 100)].map(({ position }) => position);

    expect(tableMoveRange(table, points)).toEqual({
      minX: -914,
      maxX: 114,
      minY: -609,
      maxY: 509,
    });
    expect(clampTableOffset(table, points, { x: 200, y: -800 })).toEqual({ x: 114, y: -609 });
  });
});

describe("terrain.rotate", () => {
  it("[terrain.rotate#turn] turns a house about its position", () => {
    const s0 = withTerrain(house(H, 100, 0));

    const s1 = okState(applyCommand(s0, rotate(H, 900)));

    const turned = pieceIn(s1, H);
    expect(turned).toMatchObject({ position: { x: 100, y: 0 }, facing: 900 });
    const footprint = turned && terrainFootprint(turned);
    if (footprint?.kind !== "polygon") {
      throw new Error("expected a polygon footprint");
    }
    const xs = footprint.points.map(({ x }) => x);
    const ys = footprint.points.map(({ y }) => y);
    expect(Math.min(...xs)).toBeCloseTo(49);
    expect(Math.max(...xs)).toBeCloseTo(151);
    expect(Math.min(...ys)).toBeCloseTo(-76);
    expect(Math.max(...ys)).toBeCloseTo(76);
  });

  it("fails with terrain-not-found and invalid-facing", () => {
    const s0 = withTerrain(house(H));

    expect(rejectedCode(s0, rotate(C, 900))).toBe("terrain-not-found");
    expect(rejectedCode(s0, rotate(H, 3600))).toBe("invalid-facing");
  });
});

describe("terrain.resize", () => {
  it("[terrain.resize#hill] makes the hill a bigger, taller blob-2", () => {
    const s0 = withTerrain(hill(H, 50, -20));
    const size: Resize = { type: "area", outline: "blob-2", width: 400, depth: 300, height: 76 };

    const s1 = okState(applyCommand(s0, resize(H, size)));

    expect(pieceIn(s1, H)).toEqual({ ...hill(H, 50, -20), size });
  });

  it("[terrain.resize#river] widens the river, keeping its points", () => {
    const r = river();
    const s0 = withTerrain(r);

    const s1 = okState(applyCommand(s0, resize(r.id, { type: "path", width: 152 })));

    const resized = pieceIn(s1, r.id);
    expect(resized?.size).toEqual({ ...r.size, width: 152 });
  });

  it("[terrain.resize#errors] fails with not-resizable, invalid-size and invalid-size", () => {
    const s0 = withTerrain(house(H), wood(W, 300));
    const area: Resize = { type: "area", outline: "oval", width: 200, depth: 200 };

    expect(rejectedCode(s0, resize(H, area))).toBe("not-resizable");
    expect(rejectedCode(s0, resize(W, { type: "path", width: 50 }))).toBe("invalid-size");
    expect(rejectedCode(s0, resize(W, { ...area, height: 40 }))).toBe("invalid-size");
  });

  it("fails with terrain-not-found, and with invalid-size for a size out of range built in code", () => {
    const s0 = withTerrain(wood(W));

    expect(rejectedCode(s0, resize(C, { type: "path", width: 50 }))).toBe("terrain-not-found");
    expect(
      rejectedCode(s0, resize(W, { type: "area", outline: "oval", width: 19, depth: 100 })),
    ).toBe("invalid-size");
  });

  it("[terrain.flat-side] fails with invalid-size when a wood is made a shore", () => {
    const s0 = withTerrain(wood(W));

    expect(
      rejectedCode(s0, resize(W, { type: "area", outline: "shore", width: 640, depth: 60 })),
    ).toBe("invalid-size");
  });
});

describe("terrain.resize-flat", () => {
  const TriumphTable = { width: 960, depth: 640, mat: "grass" } as const;

  function edgeWood(x: number, y: number, facing: number, depth = 60): TerrainPiece {
    return {
      id: W,
      kind: "wood",
      position: { x, y },
      facing,
      size: { type: "area", outline: "half-oval", width: 180, depth },
    };
  }

  function triumphWith(...terrain: TerrainPiece[]): GameState {
    return { ...createEmptyGame({ game: "triumph", table: TriumphTable }), terrain };
  }

  it("[terrain.resize-flat#deeper] keeps a deeper edge wood's flat side on the left edge", () => {
    const s0 = triumphWith(edgeWood(-450, 0, 900));
    const size: Resize = { type: "area", outline: "half-oval", width: 240, depth: 100 };

    const s1 = okState(applyCommand(s0, resize(W, size)));

    expect(pieceIn(s1, W)).toEqual({ ...edgeWood(-430, 0, 900), size });
  });

  it("[terrain.resize-flat#rounder] leaves a half oval made an oval where it was", () => {
    const s0 = triumphWith(edgeWood(-450, 0, 900));
    const size: Resize = { type: "area", outline: "oval", width: 140, depth: 120 };

    const s1 = okState(applyCommand(s0, resize(W, size)));

    expect(pieceIn(s1, W)?.position).toEqual({ x: -450, y: 0 });
  });

  it("[terrain.resize-flat] moves along any facing, rounding each coordinate", () => {
    const s0 = triumphWith(edgeWood(0, 0, 450));
    const size: Resize = { type: "area", outline: "half-oval", width: 180, depth: 90 };

    const s1 = okState(applyCommand(s0, resize(W, size)));

    expect(pieceIn(s1, W)?.position).toEqual({ x: 11, y: 11 });
  });

  it("[terrain.resize-flat] moves a shallower coast back to its edge", () => {
    const coast: TerrainPiece = {
      id: W,
      kind: "coast",
      position: { x: 0, y: 270 },
      facing: 1800,
      size: { type: "area", outline: "shore", width: 960, depth: 100 },
    };
    const size: Resize = { type: "area", outline: "shore", width: 960, depth: 40 };

    const s1 = okState(applyCommand(triumphWith(coast), resize(W, size)));

    expect(pieceIn(s1, W)?.position).toEqual({ x: 0, y: 300 });
  });

  it("[terrain.resize-flat] keeps the moved piece's position on the table", () => {
    const s0 = triumphWith(edgeWood(470, 0, 900, 20));
    const size: Resize = { type: "area", outline: "half-oval", width: 180, depth: 100 };

    const s1 = okState(applyCommand(s0, resize(W, size)));

    expect(pieceIn(s1, W)?.position).toEqual({ x: 480, y: 0 });
  });

  it("[terrain.resize-flat] is undone with the size and the position", () => {
    const store = createGameStore(triumphWith(edgeWood(-450, 0, 900)));

    store.dispatch(resize(W, { type: "area", outline: "half-oval", width: 240, depth: 100 }));
    store.undo();

    expect(pieceIn(store.getState(), W)).toEqual(edgeWood(-450, 0, 900));
  });
});

describe("terrain.remove", () => {
  it("[terrain.remove#two] removes A and C, leaving only B", () => {
    const s0 = withTerrain(wood(A), house(B), wood(C, 100));

    const s1 = okState(applyCommand(s0, remove(A, C)));

    expect(s1.terrain.map(({ id }) => id)).toEqual([B]);
  });

  it("fails on bad lists, removing nothing", () => {
    const s0 = withTerrain(wood(A));

    expect(rejectedCode(s0, remove())).toBe("invalid-terrain-list");
    expect(rejectedCode(s0, remove(A, A))).toBe("invalid-terrain-list");
    expect(rejectedCode(s0, remove(A, C))).toBe("terrain-not-found");
  });
});

describe("terrain.set", () => {
  const D = "TerrainDXXXXXXXXXXXXX";
  const S = "StandSXXXXXXXXXXXXXXX";
  const terrainIds = (state: GameState) => state.terrain.map(({ id }) => id);

  function triumphWithStand(): GameState {
    const stand = standAt(S, { shape: "rect", width: 40, depth: 30 }, 0, -200);
    const game = createEmptyGame({
      game: "triumph",
      table: { width: 960, depth: 640, mat: "grass" },
    });
    return { ...game, stands: [stand], units: [unitOf(unitId(0), [S])] };
  }

  it("[terrain.set#replace] replaces A and B with C and D, then with nothing; two undos bring them back", () => {
    const s0 = withTerrain(wood(A), house(B, 200));
    const store = createGameStore(s0);

    store.dispatch(set(hill(C, -300), wood(D, 300)));
    const s1 = store.getState();
    store.dispatch(set());
    const s2 = store.getState();

    expect(terrainIds(s1)).toEqual([C, D]);
    expect(s2.terrain).toEqual([]);
    expect(s2.units).toEqual(s0.units);
    expect(s2.stands).toEqual(s0.stands);
    store.undo();
    store.undo();
    expect(store.getState().terrain).toEqual([wood(A), house(B, 200)]);
  });

  it("[terrain.set#errors] fails with duplicate-id, duplicate-id and off-table, changing nothing", () => {
    const s0 = triumphWithStand();

    expect(rejectedCode(s0, set(wood(C), house(C, 100)))).toBe("duplicate-id");
    expect(rejectedCode(s0, set(wood(S)))).toBe("duplicate-id");
    expect(rejectedCode(s0, set(house(C, 481, 0)))).toBe("off-table");
  });

  it("reuses the IDs of the terrain it replaces", () => {
    const s0 = withTerrain(wood(A), house(B, 200));

    const s1 = okState(applyCommand(s0, set(house(A, -100), hill(B, 100))));

    expect(s1.terrain).toEqual([house(A, -100), hill(B, 100)]);
  });

  it("fails with duplicate-id for a unit's ID", () => {
    const s0 = newGame();

    expect(rejectedCode(s0, set(wood(s0.units[0]?.id ?? "")))).toBe("duplicate-id");
  });

  it("re-checks pieces built in code", () => {
    const s0 = withTerrain(wood(A));

    expect(rejectedCode(s0, set(wood(W), wood(H, 0.5, 0)))).toBe("invalid-position");
    expect(rejectedCode(s0, set({ ...wood(W), facing: 3600 }))).toBe("invalid-facing");
    expect(rejectedCode(s0, set({ ...hill(H), size: { ...wood(W).size } }))).toBe("invalid-size");
  });
});

describe("terrain commands as JSON", () => {
  it.each([
    `{"type":"terrain.add","args":{"piece":${RIVER_JSON}}}`,
    '{"type":"terrain.move","args":{"terrainIds":["TerrainAXXXXXXXXXXXXX"],"by":{"x":10,"y":-5}}}',
    '{"type":"terrain.rotate","args":{"terrainId":"TerrainAXXXXXXXXXXXXX","facing":450}}',
    '{"type":"terrain.resize","args":{"terrainId":"TerrainAXXXXXXXXXXXXX","size":{"type":"area","outline":"blob-2","width":400,"depth":300,"height":76}}}',
    '{"type":"terrain.resize","args":{"terrainId":"TerrainAXXXXXXXXXXXXX","size":{"type":"path","width":152}}}',
    '{"type":"terrain.remove","args":{"terrainIds":["TerrainAXXXXXXXXXXXXX","TerrainBXXXXXXXXXXXXX"]}}',
  ])("decodes and encodes back %s", (text) => {
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("rejects a path resize carrying points, at args.size.points", () => {
    const decoded = decodeJson(
      CommandSchema,
      '{"type":"terrain.resize","args":{"terrainId":"TerrainAXXXXXXXXXXXXX","size":{"type":"path","width":152,"points":[]}}}',
    );

    expect(decoded.ok ? undefined : decoded.error.path).toBe("args.size.points");
  });
});
