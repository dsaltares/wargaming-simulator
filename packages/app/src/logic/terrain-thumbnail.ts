import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { TerrainPiece, TerrainSize } from "@wargaming/core/model/terrain.ts";
import { TERRAIN_KINDS, type TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { FIELD_OF_VIEW } from "./camera.ts";

/** A gallery thumbnail's width and height in px. */
export const THUMBNAIL_SIZE = 128;

const PIECE_ID = "thumbnail-piece-00001";
/** A path's points for its thumbnail: a gentle S across 300 mm. */
const PATH_POINTS: readonly Point[] = [
  { x: -150, y: -40 },
  { x: -50, y: 30 },
  { x: 50, y: -30 },
  { x: 150, y: 40 },
];
const DEGREES = Math.PI / 180;
/** The three-quarter view: from the front right, this far above the horizon. */
const ELEVATION = 35 * DEGREES;
const AZIMUTH = 45 * DEGREES;
/** How much room is left around the piece's bounding sphere. */
const MARGIN = 1.05;

function isTerrainKind(value: string): value is TerrainKind {
  return Object.hasOwn(TERRAIN_KINDS, value);
}

/** The kind named by `?thumbnail=<kind>` in the page's query string, or null. */
export function thumbnailKind(search: string): TerrainKind | null {
  const kind = new URLSearchParams(search).get("thumbnail");
  return kind !== null && isTerrainKind(kind) ? kind : null;
}

function defaultSize(kind: TerrainKind): TerrainSize {
  const definition = TERRAIN_KINDS[kind];
  switch (definition.type) {
    case "area":
      return { type: "area", ...definition.size };
    case "path":
      return { type: "path", width: definition.size.width, points: [...PATH_POINTS] };
    case "model":
      return { type: "model" };
  }
}

/** One piece of the kind at its default size, at the table's centre facing 0. */
export function thumbnailPiece(kind: TerrainKind): TerrainPiece {
  return { id: PIECE_ID, kind, position: { x: 0, y: 0 }, facing: 0, size: defaultSize(kind) };
}

/** A game holding only the thumbnail's piece, on a grass table. */
export function thumbnailGame(kind: TerrainKind): GameState {
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [thumbnailPiece(kind)],
    stands: [],
    units: [],
    rolls: [],
  };
}

type Vec3 = { x: number; y: number; z: number };

/**
 * Where the camera sits to frame a bounding sphere from the three-quarter view, in three.js
 * axes (y up), looking at its centre.
 */
export function thumbnailEye(centre: Vec3, radius: number): Vec3 {
  const distance = (radius * MARGIN) / Math.sin((FIELD_OF_VIEW / 2) * DEGREES);
  const across = distance * Math.cos(ELEVATION);
  return {
    x: centre.x + across * Math.sin(AZIMUTH),
    y: centre.y + distance * Math.sin(ELEVATION),
    z: centre.z + across * Math.cos(AZIMUTH),
  };
}
