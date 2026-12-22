import type { Mat } from "@wargaming/core/model/mat.ts";
import { RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { MATS } from "#/logic/mats.ts";
import {
  createTextureCache,
  type LoadTexture,
  loadTextureFromPage,
  type TextureCache,
} from "./texture-cache.ts";

export type MatTextures = TextureCache<Mat>;

export function matTextureUrl(mat: Mat): string {
  return `${import.meta.env.BASE_URL}${MATS[mat].texture}`;
}

// req: mat.render
/** Names the texture after its mat, tiles it and marks its colours as sRGB. */
function prepare(texture: Texture, mat: Mat): Texture {
  texture.name = `mat:${mat}`;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// req: mat.render, mat.fallback
/** A page-long cache of mat textures: each mat is loaded at most once, and never retried. */
export function createMatTextures(load: LoadTexture = loadTextureFromPage): MatTextures {
  return createTextureCache(load, { url: matTextureUrl, prepare });
}
