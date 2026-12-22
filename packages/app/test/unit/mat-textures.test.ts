import { Texture } from "three";
import { describe, expect, it } from "vitest";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import type { LoadTexture } from "#/renderer/texture-cache.ts";

type Pending = { url: string; resolve: (texture: Texture) => void; reject: (error: Error) => void };

function controlledLoader() {
  const pending: Pending[] = [];
  const load: LoadTexture = (url) =>
    new Promise((resolve, reject) => pending.push({ url, resolve, reject }));
  return { pending, load };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the mat texture cache", () => {
  it("[mat.render] loads a mat's texture from public/mats/ on the first request only", () => {
    const { pending, load } = controlledLoader();
    const textures = createMatTextures(load);

    expect(textures.get("snow")).toEqual({ status: "loading" });
    expect(textures.get("snow")).toEqual({ status: "loading" });

    expect(pending.map(({ url }) => url)).toEqual(["/mats/snow.jpg"]);
  });

  it("[mat.render] a loaded texture is ready, named after its mat and tiled in sRGB", async () => {
    const { pending, load } = controlledLoader();
    const textures = createMatTextures(load);
    textures.get("desert");
    const texture = new Texture();

    pending[0]?.resolve(texture);
    await settled();

    expect(textures.get("desert")).toEqual({ status: "ready", texture });
    expect(texture.name).toBe("mat:desert");
    expect([texture.wrapS, texture.wrapT]).toEqual([1000, 1000]);
    expect(texture.colorSpace).toBe("srgb");
    expect(pending).toHaveLength(1);
  });

  it("[mat.fallback] a texture that fails is failed and never loaded again", async () => {
    const { pending, load } = controlledLoader();
    const textures = createMatTextures(load);
    textures.get("desert");

    pending[0]?.reject(new Error("404"));
    await settled();

    expect(textures.get("desert")).toEqual({ status: "failed" });
    expect(textures.get("desert")).toEqual({ status: "failed" });
    expect(pending).toHaveLength(1);
  });

  it("[mat.render] subscribers hear when a texture is ready or fails, until they unsubscribe", async () => {
    const { pending, load } = controlledLoader();
    const textures = createMatTextures(load);
    let calls = 0;
    const unsubscribe = textures.subscribe(() => {
      calls += 1;
    });
    textures.get("grass");
    textures.get("snow");

    pending[0]?.resolve(new Texture());
    pending[1]?.reject(new Error("404"));
    await settled();
    expect(calls).toBe(2);

    unsubscribe();
    textures.get("volcanic");
    pending[2]?.resolve(new Texture());
    await settled();
    expect(calls).toBe(2);
  });

  it("[mat.render] each mat is loaded separately", () => {
    const { pending, load } = controlledLoader();
    const textures = createMatTextures(load);

    textures.get("grass");
    textures.get("grass-dirt");

    expect(pending.map(({ url }) => url)).toEqual(["/mats/grass.jpg", "/mats/grass-dirt.jpg"]);
  });
});
