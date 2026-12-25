import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { TRIUMPH_COAST_EDGES, TRIUMPH_TERRAIN } from "#/logic/triumph/terrain.ts";

/** A size's limits and starting value, in the game's own unit. */
export type SizeLimit = { min: number; max: number; start: number };

/** A game's own name, type and limits for a terrain kind. */
export type PackTerrainKind = {
  name: string;
  type: string;
  /** A path's Width. */
  width?: SizeLimit;
  /** A coast's Depth. */
  depth?: SizeLimit;
};

export type PackTerrain = {
  /** The kinds the game names itself; the others keep the catalog's name and limits. */
  kinds: Partial<Record<TerrainKind, PackTerrainKind>>;
  /** The edges a coast's Edge field offers, the first one chosen. */
  coastEdges: readonly TableEdge[];
  crestLines: boolean;
  terrainCards: boolean;
};

// req: gallery.coast, pack.terrain, pack.terrain-ranges, pack.crest
export const PACK_TERRAIN: Readonly<Record<GameId, PackTerrain>> = {
  generic: {
    kinds: {},
    coastEdges: ["left", "right", "far", "near"],
    crestLines: false,
    terrainCards: false,
  },
  triumph: {
    kinds: TRIUMPH_TERRAIN,
    coastEdges: TRIUMPH_COAST_EDGES,
    crestLines: true,
    terrainCards: true,
  },
};
