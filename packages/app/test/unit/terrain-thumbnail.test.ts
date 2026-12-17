import { readdirSync, readFileSync } from "node:fs";
import { TerrainPieceSchema } from "@wargaming/core/model/terrain.ts";
import { TERRAIN_KIND_IDS } from "@wargaming/core/model/terrain-kinds.ts";
import { describe, expect, it } from "vitest";
import { FIELD_OF_VIEW } from "#/logic/camera.ts";
import { TERRAIN_CATALOG } from "#/logic/terrain-catalog.ts";
import {
  THUMBNAIL_SIZE,
  thumbnailEye,
  thumbnailGame,
  thumbnailKind,
  thumbnailPiece,
} from "#/logic/terrain-thumbnail.ts";

const PUBLIC = new URL("../../public", import.meta.url);
const THUMBS = new URL("../../public/terrain/thumbs/", import.meta.url);
const PNG_SIGNATURE = "89504e470d0a1a0a";

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString("hex")).toBe(PNG_SIGNATURE);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("the gallery thumbnails", () => {
  it("[gallery.open] commits one 128 × 128 PNG per kind, at the catalogue's thumbnail URL", () => {
    expect(readdirSync(THUMBS).toSorted()).toEqual(
      TERRAIN_KIND_IDS.map((kind) => `${kind}.png`).toSorted(),
    );
    for (const kind of TERRAIN_KIND_IDS) {
      const bytes = readFileSync(new URL(`.${TERRAIN_CATALOG[kind].thumbnail}`, `${PUBLIC}/`));
      expect(pngSize(bytes), kind).toEqual({ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE });
    }
  });

  it("[gallery.open] reads the kind from ?thumbnail=<kind>, and nothing else", () => {
    expect(thumbnailKind("?thumbnail=wizard-tower")).toBe("wizard-tower");
    expect(thumbnailKind("?thumbnail=dragon")).toBeNull();
    expect(thumbnailKind("?thumbnail=")).toBeNull();
    expect(thumbnailKind("")).toBeNull();
  });

  it("[gallery.open] a thumbnail's piece is a valid piece of the kind at its default size", () => {
    expect(thumbnailPiece("hill").size).toEqual({
      type: "area",
      outline: "oval",
      width: 305,
      depth: 203,
      height: 38,
    });
    expect(thumbnailPiece("river").size).toMatchObject({ type: "path", width: 102 });
    expect(thumbnailPiece("house").size).toEqual({ type: "model" });
    for (const kind of TERRAIN_KIND_IDS) {
      const game = thumbnailGame(kind);
      expect(game.terrain).toEqual([thumbnailPiece(kind)]);
      expect(game.stands).toEqual([]);
      expect(TerrainPieceSchema.safeParse(thumbnailPiece(kind)).success, kind).toBe(true);
    }
  });

  it("[gallery.open] frames the piece's bounding sphere from above the front right", () => {
    const centre = { x: 10, y: 5, z: -20 };
    const eye = thumbnailEye(centre, 100);
    const offset = { x: eye.x - centre.x, y: eye.y - centre.y, z: eye.z - centre.z };
    const distance = Math.hypot(offset.x, offset.y, offset.z);

    expect(distance * Math.sin((FIELD_OF_VIEW / 2) * (Math.PI / 180))).toBeGreaterThan(100);
    expect(offset.x).toBeCloseTo(offset.z, 6);
    expect(offset.y).toBeGreaterThan(0);
    expect(offset.x).toBeGreaterThan(0);
  });
});
