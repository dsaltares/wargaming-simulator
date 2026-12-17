import {
  type Category,
  type Outline,
  TERRAIN_KIND_IDS,
  TERRAIN_KINDS,
  type TerrainKind,
  THEMES,
  type Theme,
} from "@wargaming/core/model/terrain-kinds.ts";
import { TERRAIN_CATEGORY_COLOURS } from "#/renderer/colours.ts";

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
  wood: kindInfo("wood", "Wood"),
  field: kindInfo("field", "Field"),
  rough: kindInfo("rough", "Rough ground"),
  rocks: kindInfo("rocks", "Rocky outcrop"),
  pond: kindInfo("pond", "Pond"),
  river: kindInfo("river", "River"),
  road: kindInfo("road", "Road"),
  fence: kindInfo("fence", "Wooden fence"),
  hedge: kindInfo("hedge", "Hedge"),
  "stone-wall": kindInfo("stone-wall", "Stone wall"),
  "bridge-short": kindInfo("bridge-short", "Short bridge"),
  "bridge-long": kindInfo("bridge-long", "Long bridge"),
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
};
