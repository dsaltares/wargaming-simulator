import type { GameId } from "@wargaming/core/model/game-id.ts";
import {
  type Category,
  categoryOf,
  type Outline,
  TERRAIN_KIND_IDS,
  TERRAIN_KINDS,
  type TerrainKind,
  THEMES,
  type Theme,
} from "@wargaming/core/model/terrain-kinds.ts";
import { TERRAIN_CATEGORY_COLOURS } from "#/renderer/colours.ts";
import { HOUSES, PIPE_SUPPORT, SCATTER_MODEL_ITEMS } from "./terrain-scatter.ts";
import { triumphTerrain } from "./triumph/terrain.ts";

export type TerrainKindInfo = {
  name: string;
  /** The gallery thumbnail's URL. */
  thumbnail: string;
};

export type CategoryInfo = {
  name: string;
  /** The placeholder box's colour while a model loads or if it fails (`terrain.models`). */
  colour: string;
};

function kindInfo(kind: TerrainKind, name: string): TerrainKindInfo {
  return { name, thumbnail: `/terrain/thumbs/${kind}.png` };
}

// req: terrain.catalog
export const TERRAIN_CATALOG: Record<TerrainKind, TerrainKindInfo> = {
  hill: kindInfo("hill", "Hill"),
  "steep-hill": kindInfo("steep-hill", "Steep hill"),
  "wooded-hill": kindInfo("wooded-hill", "Wooded hill"),
  wood: kindInfo("wood", "Wood"),
  field: kindInfo("field", "Field"),
  rough: kindInfo("rough", "Rough ground"),
  marsh: kindInfo("marsh", "Marsh"),
  dunes: kindInfo("dunes", "Dunes"),
  oasis: kindInfo("oasis", "Oasis"),
  village: kindInfo("village", "Village"),
  rocks: kindInfo("rocks", "Rocky outcrop"),
  pond: kindInfo("pond", "Pond"),
  coast: kindInfo("coast", "Coast"),
  river: kindInfo("river", "River"),
  road: kindInfo("road", "Road"),
  fence: kindInfo("fence", "Wooden fence"),
  hedge: kindInfo("hedge", "Hedge"),
  "stone-wall": kindInfo("stone-wall", "Stone wall"),
  "bridge-short": kindInfo("bridge-short", "Short bridge"),
  "bridge-long": kindInfo("bridge-long", "Long bridge"),
  "bridge-small": kindInfo("bridge-small", "Small bridge"),
  ford: kindInfo("ford", "Ford"),
  house: kindInfo("house", "House"),
  barn: kindInfo("barn", "Barn"),
  cottage: kindInfo("cottage", "Cottage"),
  chapel: kindInfo("chapel", "Chapel"),
  watchtower: kindInfo("watchtower", "Watchtower"),
  "castle-wall": kindInfo("castle-wall", "Castle wall"),
  gatehouse: kindInfo("gatehouse", "Gatehouse"),
  well: kindInfo("well", "Well"),
  "ruined-wall": kindInfo("ruined-wall", "Ruined wall"),
  "wizard-tower": kindInfo("wizard-tower", "Wizard tower"),
  "standing-stones": kindInfo("standing-stones", "Standing stones"),
  "ruined-temple": kindInfo("ruined-temple", "Ruined temple"),
  "mushroom-grove": kindInfo("mushroom-grove", "Giant mushrooms"),
  crystals: kindInfo("crystals", "Crystal outcrop"),
  bunker: kindInfo("bunker", "Bunker"),
  containers: kindInfo("containers", "Cargo containers"),
  "comms-tower": kindInfo("comms-tower", "Comms tower"),
  "landing-pad": kindInfo("landing-pad", "Landing pad"),
  pipeline: kindInfo("pipeline", "Pipeline"),
  barricade: kindInfo("barricade", "Barricade"),
};

// req: terrain.catalog
export const THEME_NAMES: Record<Theme, string> = {
  nature: "Nature",
  medieval: "Medieval",
  fantasy: "Fantasy",
  futuristic: "Futuristic",
};

export const THEME_ORDER: readonly Theme[] = THEMES;

// req: terrain.catalog
/** Each theme's kinds in catalogue order. */
export const THEME_KINDS: Record<Theme, readonly TerrainKind[]> = {
  nature: kindsOf("nature"),
  medieval: kindsOf("medieval"),
  fantasy: kindsOf("fantasy"),
  futuristic: kindsOf("futuristic"),
};

export type GalleryTab = { theme: Theme; kinds: readonly TerrainKind[] };

// req: pack.terrain
/** The gallery's tabs: each theme's kinds that `offered` holds, in catalogue order, if any. */
export function galleryTabs(offered: readonly TerrainKind[]): GalleryTab[] {
  return THEME_ORDER.map((theme) => ({
    theme,
    kinds: THEME_KINDS[theme].filter((kind) => offered.includes(kind)),
  })).filter(({ kinds }) => kinds.length > 0);
}

function kindsOf(theme: Theme): TerrainKind[] {
  return TERRAIN_KIND_IDS.filter((kind) => TERRAIN_KINDS[kind].theme === theme);
}

// req: terrain.categories
export const CATEGORIES_INFO: Record<Category, CategoryInfo> = {
  hill: { name: "Hill", colour: TERRAIN_CATEGORY_COLOURS.hill },
  wood: { name: "Wood", colour: TERRAIN_CATEGORY_COLOURS.wood },
  field: { name: "Field", colour: TERRAIN_CATEGORY_COLOURS.field },
  rough: { name: "Rough", colour: TERRAIN_CATEGORY_COLOURS.rough },
  impassable: { name: "Impassable", colour: TERRAIN_CATEGORY_COLOURS.impassable },
  water: { name: "Water", colour: TERRAIN_CATEGORY_COLOURS.water },
  obstacle: { name: "Obstacle", colour: TERRAIN_CATEGORY_COLOURS.obstacle },
  building: { name: "Building", colour: TERRAIN_CATEGORY_COLOURS.building },
  road: { name: "Road", colour: TERRAIN_CATEGORY_COLOURS.road },
};

// req: gallery.area
export const OUTLINE_NAMES: Record<Outline, string> = {
  oval: "Oval",
  "rounded-rect": "Rounded rectangle",
  "blob-1": "Irregular 1",
  "blob-2": "Irregular 2",
  "blob-3": "Irregular 3",
  "half-oval": "Half oval",
  shore: "Shore",
};

/**
 * One file of a model, placed at facing 0 in the file's own units: `offset` across (x) and
 * along (y) the facing, `lift` up (0 when absent), `turn` in tenths of a degree like a facing,
 * `scale` evenly.
 */
export type ModelPart = {
  file: string;
  offset: { x: number; y: number };
  lift?: number;
  turn: number;
  scale: number;
};

export type ProceduralBuilder =
  "ruined-temple" | "standing-stones" | "comms-tower" | "containers" | "ford";

export type ModelRecipe = { parts: readonly ModelPart[] } | { builder: ProceduralBuilder };

/** The folder under `public/` holding every model file; recipes name files relative to it. */
export const MODELS_FOLDER = "terrain/models/";

const MEDIEVAL = "kaykit-medieval-hexagon";
const SPACE_BASE = "kaykit-space-base-bits";
export const NATURE = "kenney-nature-kit";
export const SPACE = "kenney-space-kit";

export function part(file: string, x = 0, y = 0, turn = 0, scale = 1): ModelPart {
  return { file, offset: { x, y }, turn, scale };
}

function single(file: string, turn = 0): ModelRecipe {
  return { parts: [part(file, 0, 0, turn)] };
}

// The Kenney bridge parts are 1 unit long along their x axis, a side's open end at -x.
/** A bridge along the facing: a side, `centres` centre parts and a side turned back. */
export function bridge(centres: number): { parts: ModelPart[] } {
  const ends = (centres + 1) / 2;
  const middle = Array.from({ length: centres }, (_, i) =>
    part(`${NATURE}/bridge_center_wood.glb`, 0, i + 1 - ends, 900),
  );
  return {
    parts: [
      part(`${NATURE}/bridge_side_wood.glb`, 0, -ends, 2700),
      ...middle,
      part(`${NATURE}/bridge_side_wood.glb`, 0, ends, 900),
    ],
  };
}

// req: terrain.render, terrain.looks
/** How each model kind is built; turns put a file's long side along its footprint's. */
export const MODEL_RECIPES: Partial<Record<TerrainKind, ModelRecipe>> = {
  "bridge-short": bridge(0),
  "bridge-long": bridge(2),
  "bridge-small": bridge(0),
  ford: { builder: "ford" },
  house: single(`${MEDIEVAL}/building_home_B_red.gltf`, 900),
  barn: single("quaternius/big-barn.glb", 900),
  cottage: single(`${MEDIEVAL}/building_home_A_red.gltf`, 900),
  chapel: single(`${MEDIEVAL}/building_church_red.gltf`),
  watchtower: single(`${MEDIEVAL}/building_tower_B_red.gltf`),
  "castle-wall": single(`${MEDIEVAL}/wall_straight.gltf`),
  gatehouse: single(`${MEDIEVAL}/wall_straight_gate.gltf`),
  well: single(`${MEDIEVAL}/building_well_red.gltf`),
  "ruined-wall": single("kenney-graveyard-kit/stone-wall-damaged.glb"),
  "wizard-tower": single(`${MEDIEVAL}/building_tower_A_red.gltf`),
  "standing-stones": { builder: "standing-stones" },
  "ruined-temple": { builder: "ruined-temple" },
  crystals: {
    parts: [
      part(`${SPACE}/rock_crystalsLargeA.glb`, -0.45, 0),
      part(`${SPACE}/rock_crystalsLargeB.glb`, 0.45, 0.1, 1200),
    ],
  },
  bunker: single(`${SPACE_BASE}/basemodule_A.gltf`),
  containers: { builder: "containers" },
  "comms-tower": { builder: "comms-tower" },
  "landing-pad": single(`${SPACE_BASE}/landingpad_large.gltf`),
  barricade: {
    parts: [
      part("quaternius/barrier-single.glb", -0.96),
      part("quaternius/barrier-single.glb", 0.96),
    ],
  },
};

export type ScatterModelItem = (typeof SCATTER_MODEL_ITEMS)[number];

// req: terrain.looks
/** The file of each scattered item that is loaded rather than built. */
export const SCATTER_ITEM_FILES = Object.fromEntries(
  SCATTER_MODEL_ITEMS.map((item) => [item, scatterItemFile(item)]),
) as Record<ScatterModelItem, string>;

function scatterItemFile(item: ScatterModelItem): string {
  if (item === PIPE_SUPPORT) {
    return `${SPACE}/${item}.glb`;
  }
  return (HOUSES as readonly string[]).includes(item)
    ? `${MEDIEVAL}/${item}.gltf`
    : `${NATURE}/${item}.glb`;
}

// req: pack.terrain, terrain-label.hover
/** The kind's name and category as the game shows them: Triumph!'s own name and type for its kinds. */
export function kindLabel(gameId: GameId, kind: TerrainKind): { name: string; type: string } {
  const triumph = triumphTerrain(gameId, kind);
  if (triumph !== undefined) {
    return { name: triumph.name, type: triumph.type };
  }
  return { name: TERRAIN_CATALOG[kind].name, type: CATEGORIES_INFO[categoryOf(kind)].name };
}
