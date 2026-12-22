import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { TERRAIN_KIND_IDS, TERRAIN_KINDS } from "@wargaming/core/model/terrain-kinds.ts";
import { describe, expect, it } from "vitest";
import { MODEL_BUILDERS } from "#/logic/terrain-builders.ts";
import {
  bridge,
  MODEL_RECIPES,
  MODELS_FOLDER,
  type ModelRecipe,
  SCATTER_ITEM_FILES,
} from "#/logic/terrain-catalog.ts";
import { SCATTER_MODEL_ITEMS } from "#/logic/terrain-scatter.ts";

const MODELS_DIR = new URL(`../../public/${MODELS_FOLDER}`, import.meta.url);
const LICENCE = new URL("../../public/terrain/LICENSE.md", import.meta.url);
const BUDGET_BYTES = 8 * 1024 * 1024;

const MODEL_KINDS = TERRAIN_KIND_IDS.filter((kind) => TERRAIN_KINDS[kind].type === "model");
const BUILDERS = ["ruined-temple", "standing-stones", "comms-tower", "containers", "ford"];

function committedFiles(): string[] {
  return readdirSync(MODELS_DIR, { recursive: true, encoding: "utf8" }).filter((path) =>
    statSync(new URL(path, MODELS_DIR)).isFile(),
  );
}

function partFiles(recipe: ModelRecipe | undefined): string[] {
  if (recipe === undefined) {
    return [];
  }
  const { parts } = "parts" in recipe ? recipe : MODEL_BUILDERS[recipe.builder]();
  return parts.map((part) => part.file);
}

describe("the terrain model files", () => {
  it("[terrain.models] keeps every model file within 8 MB in all", () => {
    const files = committedFiles();
    const bytes = files.reduce((sum, file) => sum + statSync(new URL(file, MODELS_DIR)).size, 0);

    expect(files.length).toBeGreaterThan(0);
    expect(bytes).toBeLessThanOrEqual(BUDGET_BYTES);
  });

  it("[terrain.models] gives every model file a CC0 licence line with its pack's URL", () => {
    const lines = readFileSync(LICENCE, "utf8").split("\n");
    for (const file of committedFiles()) {
      const line = lines.find((entry) => entry.startsWith(`- \`${file}\`: `));
      expect(line, `LICENSE.md line for ${file}`).toMatch(/, https:\/\/\S+, CC0 1\.0$/);
    }
  });

  it("[terrain.models] commits the files of every recipe and scattered item", () => {
    const used = [
      ...MODEL_KINDS.flatMap((kind) => partFiles(MODEL_RECIPES[kind])),
      ...Object.values(SCATTER_ITEM_FILES),
    ];
    for (const file of used) {
      expect(existsSync(new URL(file, MODELS_DIR)), file).toBe(true);
    }
  });
});

describe("the model recipes", () => {
  it("[terrain.render] gives every model kind a recipe, and only model kinds", () => {
    expect(Object.keys(MODEL_RECIPES).toSorted()).toEqual(MODEL_KINDS.toSorted());
  });

  it("[terrain.render] names a builder for the five kinds built from shapes", () => {
    for (const kind of BUILDERS) {
      expect(MODEL_RECIPES[kind as keyof typeof MODEL_RECIPES]).toEqual({ builder: kind });
    }
  });

  it("[terrain.render] lays a bridge along the facing: a side, the centres and a side turned back", () => {
    expect(bridge(2).parts).toEqual([
      {
        file: "kenney-nature-kit/bridge_side_wood.glb",
        offset: { x: 0, y: -1.5 },
        turn: 2700,
        scale: 1,
      },
      {
        file: "kenney-nature-kit/bridge_center_wood.glb",
        offset: { x: 0, y: -0.5 },
        turn: 900,
        scale: 1,
      },
      {
        file: "kenney-nature-kit/bridge_center_wood.glb",
        offset: { x: 0, y: 0.5 },
        turn: 900,
        scale: 1,
      },
      {
        file: "kenney-nature-kit/bridge_side_wood.glb",
        offset: { x: 0, y: 1.5 },
        turn: 900,
        scale: 1,
      },
    ]);
    expect(partFiles(MODEL_RECIPES["bridge-short"])).toEqual([
      "kenney-nature-kit/bridge_side_wood.glb",
      "kenney-nature-kit/bridge_side_wood.glb",
    ]);
  });

  it("[terrain.render] builds the small bridge like the short one, from files already committed", () => {
    expect(MODEL_RECIPES["bridge-small"]).toEqual(bridge(0));
  });

  it("[terrain.looks] loads every scattered item that isn't built from shapes from its kit", () => {
    expect(Object.keys(SCATTER_ITEM_FILES)).toEqual([...SCATTER_MODEL_ITEMS]);
    expect(SCATTER_ITEM_FILES.tree_oak).toBe("kenney-nature-kit/tree_oak.glb");
    expect(SCATTER_ITEM_FILES.pipe_supportHigh).toBe("kenney-space-kit/pipe_supportHigh.glb");
  });
});
