import {
  CATEGORIES,
  TERRAIN_KINDS,
  type TerrainKind,
  type TerrainKindDefinition,
  type Theme,
} from "@wargaming/core/model/terrain-kinds.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import {
  CATEGORIES_INFO,
  galleryTabs,
  kindLabel,
  TERRAIN_CATALOG,
  THEME_KINDS,
  THEME_NAMES,
  THEME_ORDER,
} from "#/logic/terrain-catalog.ts";

function sizeText({ type, size }: TerrainKindDefinition): string {
  if (type === "path") {
    return `width ${size.width}`;
  }
  if (type === "model") {
    return `${size.width} × ${size.depth}`;
  }
  if (size.outline === "shore") {
    return `shore, depth ${size.depth}`;
  }
  const height = size.height === undefined ? "" : `, height ${size.height}`;
  return `${size.outline} ${size.width} × ${size.depth}${height}`;
}

function listed(theme: Theme): string[] {
  return THEME_KINDS[theme].map((kind) => {
    const definition: TerrainKindDefinition = TERRAIN_KINDS[kind];
    const { type, category } = definition;
    return `${kind} "${TERRAIN_CATALOG[kind].name}", ${type}, ${category}, ${sizeText(definition)}`;
  });
}

describe("the terrain catalogue", () => {
  it("[terrain.catalog#nature] lists Nature's 24 kinds in order", () => {
    expect(THEME_NAMES.nature).toBe("Nature");
    expect(listed("nature")).toEqual([
      'hill "Hill", area, hill, oval 305 × 203, height 38',
      'steep-hill "Steep hill", area, hill, oval 254 × 203, height 51',
      'wooded-hill "Wooded hill", area, hill, oval 254 × 203, height 38',
      'wood "Wood", area, wood, oval 254 × 203',
      'field "Field", area, field, rounded-rect 254 × 152',
      'rough "Rough ground", area, rough, blob-1 203 × 152',
      'marsh "Marsh", area, rough, blob-1 254 × 203',
      'dunes "Dunes", area, rough, blob-3 254 × 203',
      'oasis "Oasis", area, water, oval 203 × 152',
      'village "Village", area, building, rounded-rect 254 × 203',
      'rocks "Rocky outcrop", area, impassable, blob-2 152 × 127',
      'pond "Pond", area, water, oval 203 × 152',
      'coast "Coast", area, water, shore, depth 51',
      'river "River", path, water, width 102',
      'road "Road", path, road, width 51',
      'fence "Wooden fence", path, obstacle, width 13',
      'hedge "Hedge", path, obstacle, width 25',
      'stone-wall "Stone wall", path, obstacle, width 18',
      'bridge-short "Short bridge", model, road, 64 × 127',
      'bridge-long "Long bridge", model, road, 64 × 229',
      'bridge-small "Small bridge", model, road, 20 × 60',
      'ford "Ford", model, road, 20 × 60',
      'house "House", model, building, 152 × 102',
      'barn "Barn", model, building, 203 × 127',
    ]);
  });

  it("[terrain.catalog#medieval] lists Medieval's 7 kinds in order", () => {
    expect(THEME_NAMES.medieval).toBe("Medieval");
    expect(listed("medieval")).toEqual([
      'cottage "Cottage", model, building, 127 × 89',
      'chapel "Chapel", model, building, 127 × 229',
      'watchtower "Watchtower", model, building, 76 × 76',
      'castle-wall "Castle wall", model, obstacle, 203 × 38',
      'gatehouse "Gatehouse", model, building, 152 × 102',
      'well "Well", model, obstacle, 38 × 38',
      'ruined-wall "Ruined wall", model, obstacle, 152 × 25',
    ]);
  });

  it("[terrain.catalog#fantasy] lists Fantasy's 5 kinds in order", () => {
    expect(THEME_NAMES.fantasy).toBe("Fantasy");
    expect(listed("fantasy")).toEqual([
      'wizard-tower "Wizard tower", model, building, 102 × 102',
      'standing-stones "Standing stones", model, impassable, 152 × 152',
      'ruined-temple "Ruined temple", model, building, 203 × 152',
      'mushroom-grove "Giant mushrooms", area, wood, blob-3 203 × 203',
      'crystals "Crystal outcrop", model, impassable, 127 × 102',
    ]);
  });

  it("[terrain.catalog#futuristic] lists Futuristic's 6 kinds in order", () => {
    expect(THEME_NAMES.futuristic).toBe("Futuristic");
    expect(listed("futuristic")).toEqual([
      'bunker "Bunker", model, building, 152 × 127',
      'containers "Cargo containers", model, obstacle, 127 × 51',
      'comms-tower "Comms tower", model, building, 64 × 64',
      'landing-pad "Landing pad", model, road, 203 × 203',
      'pipeline "Pipeline", path, obstacle, width 25',
      'barricade "Barricade", model, obstacle, 127 × 25',
    ]);
  });

  it("[terrain.catalog] orders the themes Nature, Medieval, Fantasy, Futuristic, covering all 42 kinds", () => {
    expect(THEME_ORDER.map((theme) => THEME_NAMES[theme])).toEqual([
      "Nature",
      "Medieval",
      "Fantasy",
      "Futuristic",
    ]);
    expect(THEME_ORDER.flatMap((theme) => THEME_KINDS[theme])).toEqual(Object.keys(TERRAIN_KINDS));
    expect(Object.keys(TERRAIN_KINDS)).toHaveLength(42);
  });

  it("[terrain.catalog] gives each kind a thumbnail named after it", () => {
    for (const [kind, info] of Object.entries(TERRAIN_CATALOG)) {
      expect(info.thumbnail).toBe(`/terrain/thumbs/${kind}.png`);
    }
  });

  it("[terrain.categories] names every category and gives it a colour", () => {
    expect(CATEGORIES.map((category) => CATEGORIES_INFO[category].name)).toEqual([
      "Hill",
      "Wood",
      "Field",
      "Rough",
      "Impassable",
      "Water",
      "Obstacle",
      "Building",
      "Road",
    ]);
    for (const category of CATEGORIES) {
      expect(CATEGORIES_INFO[category].colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("the gallery's tabs", () => {
  it("[pack.terrain] keeps only the offered kinds in catalogue order, and no empty tab", () => {
    expect(galleryTabs(["road", "hill", "river", "rough", "field", "wood"])).toEqual([
      { theme: "nature", kinds: ["hill", "wood", "field", "rough", "river", "road"] },
    ]);
  });

  it("[pack.terrain] offers every theme when every kind is offered", () => {
    expect(galleryTabs(Object.keys(TERRAIN_KINDS) as TerrainKind[])).toEqual(
      THEME_ORDER.map((theme) => ({ theme, kinds: THEME_KINDS[theme] })),
    );
  });

  it("[pack.terrain#gallery] a Generic game keeps its four tabs and its own names", () => {
    const tabs = galleryTabs(PACKS.generic.terrain);
    expect(tabs.map(({ theme }) => THEME_NAMES[theme])).toEqual([
      "Nature",
      "Medieval",
      "Fantasy",
      "Futuristic",
    ]);
    expect(tabs[0]?.kinds).toContain("house");
    expect(tabs[0]?.kinds.slice(0, 2).map((kind) => kindLabel("generic", kind))).toEqual([
      { name: "Hill", type: "Hill" },
      { name: "Steep hill", type: "Hill" },
    ]);
  });
});
