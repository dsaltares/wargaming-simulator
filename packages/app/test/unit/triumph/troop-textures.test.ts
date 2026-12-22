import { Texture } from "three";
import { describe, expect, it } from "vitest";
import type { LoadTexture } from "#/renderer/texture-cache.ts";
import { createTroopTextures } from "#/renderer/triumph/troop-textures.ts";

type Pending = { url: string; resolve: (texture: Texture) => void; reject: (error: Error) => void };

function controlledLoader() {
  const pending: Pending[] = [];
  const load: LoadTexture = (url) =>
    new Promise((resolve, reject) => pending.push({ url, resolve, reject }));
  return { pending, load };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the troop art cache", () => {
  it("[troop.art] loads each type's and general's art once, by its URL", () => {
    const { pending, load } = controlledLoader();
    const textures = createTroopTextures(load);

    expect(textures.get({ kind: "troop", troop: { type: "spear" } })).toEqual({
      status: "loading",
    });
    textures.get({ kind: "troop", troop: { type: "spear" } });
    textures.get({ kind: "troop", troop: { type: "spear", general: true } });

    expect(pending.map(({ url }) => url)).toEqual([
      "/triumph/spear.webp",
      "/triumph/spear-general.webp",
    ]);
  });

  it("[troop.art] loaded art is ready, named after its type, sRGB and anisotropic", async () => {
    const { pending, load } = controlledLoader();
    const textures = createTroopTextures(load);
    textures.get({ kind: "troop", troop: { type: "knights" } });
    textures.get({ kind: "troop", troop: { type: "knights", general: true } });
    const plain = new Texture();
    const general = new Texture();

    pending[0]?.resolve(plain);
    pending[1]?.resolve(general);
    await settled();

    expect(textures.get({ kind: "troop", troop: { type: "knights" } })).toEqual({
      status: "ready",
      texture: plain,
    });
    expect([plain.name, general.name]).toEqual(["troop:knights", "troop:knights:general"]);
    expect([plain.colorSpace, plain.anisotropy]).toEqual(["srgb", 8]);
  });

  it("[camp.art] loads a camp's art once, by its URL, named after its kind", async () => {
    const { pending, load } = controlledLoader();
    const textures = createTroopTextures(load);
    textures.get({ kind: "camp", camp: "fortified-camp" });
    textures.get({ kind: "camp", camp: "fortified-camp" });
    const texture = new Texture();

    pending[0]?.resolve(texture);
    await settled();

    expect(pending.map(({ url }) => url)).toEqual(["/triumph/camps/fortified-camp.webp"]);
    expect(textures.get({ kind: "camp", camp: "fortified-camp" })).toEqual({
      status: "ready",
      texture,
    });
    expect([texture.name, texture.colorSpace, texture.anisotropy]).toEqual([
      "camp:fortified-camp",
      "srgb",
      8,
    ]);
  });

  it("[troop.art-fallback] art that fails is failed and never loaded again", async () => {
    const { pending, load } = controlledLoader();
    const textures = createTroopTextures(load);
    let calls = 0;
    textures.subscribe(() => {
      calls += 1;
    });
    textures.get({ kind: "troop", troop: { type: "spear" } });

    pending[0]?.reject(new Error("404"));
    await settled();

    expect(textures.get({ kind: "troop", troop: { type: "spear" } })).toEqual({ status: "failed" });
    expect(pending).toHaveLength(1);
    expect(calls).toBe(1);
  });
});
