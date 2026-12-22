import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";

// req: pack.crest
export function showsCrestLines(gameId: GameId): boolean {
  return gameId === "triumph";
}

// req: pack.terrain
export const TRIUMPH_TERRAIN_KINDS = [
  "hill",
  "steep-hill",
  "wooded-hill",
  "wood",
  "field",
  "rough",
  "marsh",
  "dunes",
  "oasis",
  "village",
  "coast",
  "river",
  "road",
  "bridge-small",
  "ford",
] as const satisfies readonly TerrainKind[];
export type TriumphTerrainKind = (typeof TRIUMPH_TERRAIN_KINDS)[number];

export type TriumphTerrainType = "Open" | "Difficult" | "Impassable";

/** A size's limits and starting value, in MU. */
export type MuLimit = { min: number; max: number; start: number };

export type TriumphTerrain = {
  name: string;
  type: TriumphTerrainType;
  /** A stream's or road's Width. */
  width?: MuLimit;
  /** A coast's Depth. */
  depth?: MuLimit;
};

// req: pack.terrain, pack.terrain-ranges
export const TRIUMPH_TERRAIN: Record<TriumphTerrainKind, TriumphTerrain> = {
  hill: { name: "Gentle hill", type: "Open" },
  "steep-hill": { name: "Steep hill", type: "Difficult" },
  "wooded-hill": { name: "Wooded hill", type: "Difficult" },
  wood: { name: "Woods", type: "Difficult" },
  field: { name: "Ploughed field", type: "Difficult" },
  rough: { name: "Rough", type: "Difficult" },
  marsh: { name: "Marsh", type: "Difficult" },
  dunes: { name: "Dunes", type: "Difficult" },
  oasis: { name: "Oasis", type: "Difficult" },
  village: { name: "Village", type: "Difficult" },
  coast: { name: "Coast", type: "Impassable", depth: { min: 1.5, max: 3, start: 2 } },
  river: { name: "Stream", type: "Difficult", width: { min: 1, max: 2, start: 1.5 } },
  road: { name: "Road", type: "Open", width: { min: 0.5, max: 1, start: 1 } },
  "bridge-small": { name: "Small bridge", type: "Open" },
  ford: { name: "Ford", type: "Open" },
};

// req: pack.terrain-ranges
export const TRIUMPH_COAST_EDGES: readonly TableEdge[] = ["left", "right"];

function isTriumphKind(kind: TerrainKind): kind is TriumphTerrainKind {
  return (TRIUMPH_TERRAIN_KINDS as readonly TerrainKind[]).includes(kind);
}

// req: pack.terrain
/** Triumph!'s entry for the kind in a Triumph! game, or undefined for any other game or kind. */
export function triumphTerrain(gameId: GameId, kind: TerrainKind): TriumphTerrain | undefined {
  return gameId === "triumph" && isTriumphKind(kind) ? TRIUMPH_TERRAIN[kind] : undefined;
}
