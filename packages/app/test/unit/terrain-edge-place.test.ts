import { describe, expect, it } from "vitest";
import { coastPlacement, halfOvalPose, nearestEdge } from "#/logic/terrain-edge-place.ts";

const TRIUMPH_TABLE = { width: 960, depth: 640, mat: "grass" } as const;
const GENERIC_TABLE = { width: 1829, depth: 1219, mat: "grass" } as const;
const MARSH = { width: 240, depth: 100 };

describe("where an edge piece goes", () => {
  it("[gallery.place-edge#far] a focus at (-300, 290) puts the half oval at (-300, 270) facing 1800", () => {
    expect(halfOvalPose(TRIUMPH_TABLE, { x: -300, y: 290 }, MARSH)).toEqual({
      position: { x: -300, y: 270 },
      facing: 1800,
    });
  });

  it("[gallery.place-edge#corner] a focus at (-470, 250) puts it on the left edge, moved to (-430, 200) facing 900", () => {
    expect(halfOvalPose(TRIUMPH_TABLE, { x: -470, y: 250 }, MARSH)).toEqual({
      position: { x: -430, y: 200 },
      facing: 900,
    });
  });

  it("[gallery.place-edge] ties go to the near, left, far, then right edge", () => {
    expect(nearestEdge(TRIUMPH_TABLE, { x: 0, y: 0 })).toBe("near");
    expect(nearestEdge({ ...TRIUMPH_TABLE, width: 640 }, { x: 0, y: 0 })).toBe("near");
    expect(nearestEdge(TRIUMPH_TABLE, { x: -320, y: 0 })).toBe("left");
    expect(nearestEdge(TRIUMPH_TABLE, { x: 160, y: 0 })).toBe("near");
    expect(nearestEdge(TRIUMPH_TABLE, { x: 320, y: 0 })).toBe("right");
    expect(nearestEdge(TRIUMPH_TABLE, { x: 400, y: 240 })).toBe("far");
    expect(nearestEdge(TRIUMPH_TABLE, { x: 480, y: 320 })).toBe("far");
  });

  it("[gallery.place-edge] a focus off the table is measured to each edge as a segment", () => {
    expect(nearestEdge(TRIUMPH_TABLE, { x: 600, y: 300 })).toBe("right");
    expect(nearestEdge(TRIUMPH_TABLE, { x: 300, y: 600 })).toBe("far");
    expect(halfOvalPose(TRIUMPH_TABLE, { x: 1200, y: 700 }, MARSH)).toEqual({
      position: { x: 360, y: 270 },
      facing: 1800,
    });
  });

  it("[gallery.place-edge] the centre is the focus rounded to whole mm, and at the middle when the side is longer than the edge", () => {
    expect(halfOvalPose(TRIUMPH_TABLE, { x: 10.6, y: -300 }, MARSH).position).toEqual({
      x: 11,
      y: -270,
    });
    expect(halfOvalPose(TRIUMPH_TABLE, { x: -0.3, y: -300 }, MARSH).position).toEqual({
      x: 0,
      y: -270,
    });
    expect(halfOvalPose(TRIUMPH_TABLE, { x: 470, y: 250 }, { width: 700, depth: 100 })).toEqual({
      position: { x: 430, y: 0 },
      facing: 2700,
    });
  });

  it("[gallery.place-edge] on an odd table length the flat side stays on the table", () => {
    const pose = halfOvalPose(GENERIC_TABLE, { x: 900, y: -600 }, MARSH);
    expect(pose).toEqual({ position: { x: 794, y: -560 }, facing: 0 });
  });
});

describe("where a coast goes", () => {
  it("[gallery.coast#far] a 102 mm coast on a 6 × 4 ft table's far edge is 1829 mm wide at (0, 559) facing 1800", () => {
    expect(coastPlacement(GENERIC_TABLE, "far", 102)).toEqual({
      position: { x: 0, y: 559 },
      facing: 1800,
      size: { type: "area", outline: "shore", width: 1829, depth: 102 },
    });
  });

  it("[gallery.coast] lies along any of the four edges, as long as the edge, on a custom table", () => {
    const table = { width: 1500, depth: 900, mat: "grass" } as const;
    const pieces = (["left", "right", "far", "near"] as const).map((edge) =>
      coastPlacement(table, edge, 60),
    );
    expect(pieces.map(({ position, facing, size }) => [position, facing, size.width])).toEqual([
      [{ x: -720, y: 0 }, 900, 900],
      [{ x: 720, y: 0 }, 2700, 900],
      [{ x: 0, y: 420 }, 1800, 1500],
      [{ x: 0, y: -420 }, 0, 1500],
    ]);
    expect(coastPlacement(GENERIC_TABLE, "left", 60)).toEqual({
      position: { x: -885, y: 0 },
      facing: 900,
      size: { type: "area", outline: "shore", width: 1219, depth: 60 },
    });
  });
});
