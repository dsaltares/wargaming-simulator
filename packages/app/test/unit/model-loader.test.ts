import { Box3, BoxGeometry, Group, Mesh, type Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fitToFootprint } from "#/renderer/terrain/model-fit.ts";
import { createTerrainModelLoader, type LoadFile } from "#/renderer/terrain/model-loader.ts";

function boxModel(width: number, height: number, depth: number): Object3D {
  const model = new Group();
  model.add(new Mesh(new BoxGeometry(width, height, depth)));
  return model;
}

function recordingFiles() {
  const requests: string[] = [];
  const load: LoadFile = (file) => {
    requests.push(file);
    return Promise.resolve(boxModel(1, 0.5, 1));
  };
  return { requests, load };
}

function bounds(object: Object3D): Box3 {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object, true);
}

describe("the terrain model loader", () => {
  it("[terrain.models] assembles a kind from its recipe's parts, each file fetched once", async () => {
    const files = recordingFiles();
    const load = createTerrainModelLoader(files.load);

    const long = await load("bridge-long");
    await load("bridge-short");

    expect(long.children).toHaveLength(4);
    expect(files.requests.toSorted()).toEqual([
      "kenney-nature-kit/bridge_center_wood.glb",
      "kenney-nature-kit/bridge_side_wood.glb",
    ]);
    const box = bounds(long);
    expect(box.min.z).toBeCloseTo(-2, 5);
    expect(box.max.z).toBeCloseTo(2, 5);
    expect(box.max.x).toBeCloseTo(0.5, 5);
  });

  it("[terrain.models] centres each file in plan before placing its parts", async () => {
    const offCentre: LoadFile = () => {
      const model = boxModel(0.8, 0.5, 0.8);
      model.position.set(2, 0, 1.5);
      return Promise.resolve(model);
    };

    const crystals = await createTerrainModelLoader(offCentre)("crystals");

    const [first, second] = crystals.children.map(bounds);
    expect(first?.getCenter(new Vector3()).x).toBeCloseTo(-0.45, 5);
    expect(first?.getCenter(new Vector3()).z).toBeCloseTo(0, 5);
    expect(second?.getCenter(new Vector3()).x).toBeCloseTo(0.45, 5);
    expect(second?.getCenter(new Vector3()).z).toBeCloseTo(-0.1, 5);
  });

  it("[terrain.models] loads a scattered item's file by its key", async () => {
    const files = recordingFiles();

    await createTerrainModelLoader(files.load)("tree_oak");

    expect(files.requests).toEqual(["kenney-nature-kit/tree_oak.glb"]);
  });

  it("[terrain.looks] builds a procedural kind from its files and boxes", async () => {
    const files = recordingFiles();
    const load = createTerrainModelLoader(files.load);

    const temple = await load("ruined-temple");
    const built = await load("containers");

    expect(files.requests.toSorted()).toEqual([
      "kenney-nature-kit/statue_column.glb",
      "kenney-nature-kit/statue_columnDamaged.glb",
    ]);
    expect(temple.children).toHaveLength(10);
    expect(bounds(temple).max.y).toBeCloseTo(0.16 + 0.25, 5);
    expect(built.children.length).toBeGreaterThan(2);
    expect(bounds(built).max.y).toBeCloseTo(2 * 2.59, 5);
  });

  it("[terrain.models] fails an unknown key and a failed file", async () => {
    const files = recordingFiles();
    const load = createTerrainModelLoader(files.load);
    const failing = createTerrainModelLoader(() => Promise.reject(new Error("404")));

    await expect(load("hill")).rejects.toThrow();
    await expect(failing("house")).rejects.toThrow("404");
    await expect(failing("standing-stones")).rejects.toThrow("404");
    expect(files.requests).toEqual([]);
  });
});

describe("fitting a model to its footprint", () => {
  it("[terrain.render] scales evenly to touch the tighter axis, centred, its bottom on the ground", () => {
    const model = boxModel(4, 2, 1);
    model.position.set(10, 3, -5);

    const box = bounds(fitToFootprint(model, { width: 152, depth: 102 }));

    expect(box.min.x).toBeCloseTo(-76, 5);
    expect(box.max.x).toBeCloseTo(76, 5);
    expect(box.min.z).toBeCloseTo(-19, 5);
    expect(box.max.z).toBeCloseTo(19, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(box.max.y).toBeCloseTo(76, 5);
  });

  it("[terrain.render] leaves an empty model as it is", () => {
    const fitted = fitToFootprint(new Group(), { width: 10, depth: 10 });

    expect(fitted.scale.x).toBe(1);
  });
});
