import {
  type Material,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  SRGBColorSpace,
} from "three";
import { describe, expect, it } from "vitest";
import { commands } from "vitest/browser";
import { NATURE } from "#/logic/terrain-catalog.ts";
import { createModelFileLoader } from "#/renderer/terrain/model-loader.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    listModelFiles: () => Promise<string[]>;
  }
}

function materialsOf(model: Object3D): Material[] {
  const materials: Material[] = [];
  model.traverse((object) => {
    if (object instanceof Mesh) {
      materials.push(...[object.material].flat());
    }
  });
  return materials;
}

function srgb(material: Material) {
  const { r, g, b } = (material as MeshStandardMaterial).color.getRGB(
    { r: 0, g: 0, b: 0 },
    SRGBColorSpace,
  );
  return { r, g, b };
}

describe("the terrain models' materials", () => {
  it("[light.natural-models#matte] gives every material of every model file metalness 0", async () => {
    const files = await commands.listModelFiles();
    const load = createModelFileLoader();

    const models = await Promise.all(files.map(load));

    expect(files).toHaveLength(62);
    models.forEach((model, i) => {
      const materials = materialsOf(model);
      expect(materials.length, files[i]).toBeGreaterThan(0);
      for (const material of materials) {
        expect(material, `${files[i]}: ${material.name}`).toMatchObject({ metalness: 0 });
      }
    });
  });

  it("[light.natural-models#palette] colours leaves and grass green, bark and earth brown, stone grey", async () => {
    const load = createModelFileLoader();
    const files = ["tree_default", "tree_pineDefaultA", "rock_largeA", "stone_tallA"];

    const models = await Promise.all(files.map((file) => load(`${NATURE}/${file}.glb`)));

    const colours = new Map(models.flatMap(materialsOf).map((m) => [m.name, srgb(m)]));
    for (const green of ["leafsGreen", "leafsDark", "grass"]) {
      const { r, g, b } = colours.get(green) ?? { r: 1, g: 0, b: 0 };
      expect(g, green).toBeGreaterThan(Math.max(r, b));
    }
    for (const brown of ["woodBark", "woodBarkDark", "dirt"]) {
      const { r, g, b } = colours.get(brown) ?? { r: 0, g: 0, b: 1 };
      expect(r, brown).toBeGreaterThan(Math.max(g, b));
      expect(b, brown).toBeLessThan(Math.min(r, g));
    }
    const { r, g, b } = colours.get("stone") ?? { r: 1, g: 0, b: 0 };
    expect(Math.max(r, g, b)).toBeLessThanOrEqual(1.3 * Math.min(r, g, b));
  });
});
