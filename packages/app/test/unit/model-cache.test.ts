import { Group, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { createModelCache, type LoadModel } from "#/renderer/terrain/model-cache.ts";

type Pending = { key: string; resolve: (model: Object3D) => void; reject: (error: Error) => void };

function controlledLoader() {
  const pending: Pending[] = [];
  const load: LoadModel = (key) =>
    new Promise((resolve, reject) => pending.push({ key, resolve, reject }));
  return { pending, load };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the terrain model cache", () => {
  it("[terrain.models] requests a model the first time it is asked for, and only then", () => {
    const { pending, load } = controlledLoader();
    const models = createModelCache(load);

    expect(models.get("barn")).toEqual({ status: "loading" });
    expect(models.get("barn")).toEqual({ status: "loading" });
    models.get("house");

    expect(pending.map(({ key }) => key)).toEqual(["barn", "house"]);
  });

  it("[terrain.models] a loaded model is ready and kept", async () => {
    const { pending, load } = controlledLoader();
    const models = createModelCache(load);
    models.get("barn");
    const model = new Group();

    pending[0]?.resolve(model);
    await settled();

    expect(models.get("barn")).toEqual({ status: "ready", model });
    expect(pending).toHaveLength(1);
  });

  it("[terrain.models] a model that fails stays failed and is never requested again", async () => {
    const { pending, load } = controlledLoader();
    const models = createModelCache(load);
    models.get("barn");

    pending[0]?.reject(new Error("404"));
    await settled();

    expect(models.get("barn")).toEqual({ status: "failed" });
    expect(models.get("barn")).toEqual({ status: "failed" });
    expect(pending).toHaveLength(1);
  });

  it("[terrain.models] subscribers hear when a model is ready or fails, until they unsubscribe", async () => {
    const { pending, load } = controlledLoader();
    const models = createModelCache(load);
    let calls = 0;
    const unsubscribe = models.subscribe(() => {
      calls += 1;
    });
    models.get("barn");
    models.get("house");

    pending[0]?.resolve(new Group());
    pending[1]?.reject(new Error("404"));
    await settled();
    expect(calls).toBe(2);

    unsubscribe();
    models.get("well");
    pending[2]?.resolve(new Group());
    await settled();
    expect(calls).toBe(2);
  });
});
