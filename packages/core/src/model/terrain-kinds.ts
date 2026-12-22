import { z } from "zod";

// req: terrain.categories
export const CATEGORIES = [
  "hill",
  "wood",
  "field",
  "rough",
  "impassable",
  "water",
  "obstacle",
  "building",
  "road",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const THEMES = ["nature", "medieval", "fantasy", "futuristic"] as const;
export type Theme = (typeof THEMES)[number];

// req: terrain.outline
export const OUTLINES = [
  "oval",
  "rounded-rect",
  "blob-1",
  "blob-2",
  "blob-3",
  "half-oval",
  "shore",
] as const;
export type Outline = (typeof OUTLINES)[number];

// req: terrain.flat-side
export function hasFlatSide(outline: Outline): boolean {
  return outline === "half-oval" || outline === "shore";
}

export type TerrainType = "area" | "path" | "model";

type AreaDefault = { outline: Outline; width: number; depth: number; height?: number };
type Kind<T extends TerrainType, S> = { theme: Theme; type: T; category: Category; size: S };
export type TerrainKindDefinition =
  | Kind<"area", AreaDefault>
  | Kind<"path", { width: number }>
  | Kind<"model", { width: number; depth: number }>;

function area(theme: Theme, category: Category, size: AreaDefault): TerrainKindDefinition {
  return { theme, type: "area", category, size };
}

function path(theme: Theme, category: Category, width: number): TerrainKindDefinition {
  return { theme, type: "path", category, size: { width } };
}

function model(
  theme: Theme,
  category: Category,
  width: number,
  depth: number,
): TerrainKindDefinition {
  return { theme, type: "model", category, size: { width, depth } };
}

// req: terrain.catalog
// Areas and paths carry their default size, models their fixed footprint, in mm.
export const TERRAIN_KINDS = {
  hill: area("nature", "hill", { outline: "oval", width: 305, depth: 203, height: 38 }),
  "steep-hill": area("nature", "hill", { outline: "oval", width: 254, depth: 203, height: 51 }),
  "wooded-hill": area("nature", "hill", { outline: "oval", width: 254, depth: 203, height: 38 }),
  wood: area("nature", "wood", { outline: "oval", width: 254, depth: 203 }),
  field: area("nature", "field", { outline: "rounded-rect", width: 254, depth: 152 }),
  rough: area("nature", "rough", { outline: "blob-1", width: 203, depth: 152 }),
  marsh: area("nature", "rough", { outline: "blob-1", width: 254, depth: 203 }),
  dunes: area("nature", "rough", { outline: "blob-3", width: 254, depth: 203 }),
  oasis: area("nature", "water", { outline: "oval", width: 203, depth: 152 }),
  village: area("nature", "building", { outline: "rounded-rect", width: 254, depth: 203 }),
  rocks: area("nature", "impassable", { outline: "blob-2", width: 152, depth: 127 }),
  pond: area("nature", "water", { outline: "oval", width: 203, depth: 152 }),
  // A coast is as wide as its table edge (gallery.coast); this width is only the thumbnail's.
  coast: area("nature", "water", { outline: "shore", width: 305, depth: 51 }),
  river: path("nature", "water", 102),
  road: path("nature", "road", 51),
  fence: path("nature", "obstacle", 13),
  hedge: path("nature", "obstacle", 25),
  "stone-wall": path("nature", "obstacle", 18),
  "bridge-short": model("nature", "road", 64, 127),
  "bridge-long": model("nature", "road", 64, 229),
  "bridge-small": model("nature", "road", 20, 60),
  ford: model("nature", "road", 20, 60),
  house: model("nature", "building", 152, 102),
  barn: model("nature", "building", 203, 127),
  cottage: model("medieval", "building", 127, 89),
  chapel: model("medieval", "building", 127, 229),
  watchtower: model("medieval", "building", 76, 76),
  "castle-wall": model("medieval", "obstacle", 203, 38),
  gatehouse: model("medieval", "building", 152, 102),
  well: model("medieval", "obstacle", 38, 38),
  "ruined-wall": model("medieval", "obstacle", 152, 25),
  "wizard-tower": model("fantasy", "building", 102, 102),
  "standing-stones": model("fantasy", "impassable", 152, 152),
  "ruined-temple": model("fantasy", "building", 203, 152),
  "mushroom-grove": area("fantasy", "wood", { outline: "blob-3", width: 203, depth: 203 }),
  crystals: model("fantasy", "impassable", 127, 102),
  bunker: model("futuristic", "building", 152, 127),
  containers: model("futuristic", "obstacle", 127, 51),
  "comms-tower": model("futuristic", "building", 64, 64),
  "landing-pad": model("futuristic", "road", 203, 203),
  pipeline: path("futuristic", "obstacle", 25),
  barricade: model("futuristic", "obstacle", 127, 25),
} as const satisfies Record<string, TerrainKindDefinition>;

export type TerrainKind = keyof typeof TERRAIN_KINDS;
export const TERRAIN_KIND_IDS = Object.keys(TERRAIN_KINDS) as [TerrainKind, ...TerrainKind[]];
export const TerrainKindSchema = z.enum(TERRAIN_KIND_IDS);

// req: terrain.categories
export function categoryOf(kind: TerrainKind): Category {
  return TERRAIN_KINDS[kind].category;
}
