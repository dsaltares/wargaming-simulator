import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { SRGBColorSpace, type Texture } from "three";
import { troopArtUrl } from "#/logic/triumph/troops.ts";
import {
  createTextureCache,
  type LoadTexture,
  loadTextureFromPage,
  type TextureCache,
} from "#/renderer/texture-cache.ts";

export type TroopTextures = TextureCache<Troop>;

/** The table is mostly seen at an angle, where the art would blur without it. */
const ANISOTROPY = 8;

// req: troop.art
/** Names the texture after its type, and the general's, and marks its colours as sRGB. */
function prepare(texture: Texture, troop: Troop): Texture {
  texture.name = troop.general === true ? `troop:${troop.type}:general` : `troop:${troop.type}`;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

// req: troop.art, troop.art-fallback
/** A page-long cache of troop art by URL: each image is loaded at most once, and never retried. */
export function createTroopTextures(load: LoadTexture = loadTextureFromPage): TroopTextures {
  return createTextureCache(load, { url: troopArtUrl, prepare });
}
