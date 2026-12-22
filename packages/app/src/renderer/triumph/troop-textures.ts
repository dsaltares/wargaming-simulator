import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { SRGBColorSpace, type Texture } from "three";
import { campArtUrl } from "#/logic/triumph/camps.ts";
import { troopArtUrl } from "#/logic/triumph/troops.ts";
import {
  createTextureCache,
  type LoadTexture,
  loadTextureFromPage,
  type TextureCache,
} from "#/renderer/texture-cache.ts";

// req: troop.art, camp.art
/** What a stand's art shows: its troop, or its kind of camp. */
export type StandArt = { kind: "troop"; troop: Troop } | { kind: "camp"; camp: CampKindId };

export type TroopTextures = TextureCache<StandArt>;

/** The table is mostly seen at an angle, where the art would blur without it. */
const ANISOTROPY = 8;

function artUrl(art: StandArt): string {
  return art.kind === "camp" ? campArtUrl(art.camp) : troopArtUrl(art.troop);
}

function artName(art: StandArt): string {
  if (art.kind === "camp") {
    return `camp:${art.camp}`;
  }
  const { troop } = art;
  return troop.general === true ? `troop:${troop.type}:general` : `troop:${troop.type}`;
}

// req: troop.art, camp.art
/** Names the texture after its type, the general's or its camp, and marks its colours as sRGB. */
function prepare(texture: Texture, art: StandArt): Texture {
  texture.name = artName(art);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

// req: troop.art, troop.art-fallback, camp.art
/** A page-long cache of stand art by URL: each image is loaded at most once, and never retried. */
export function createTroopTextures(load: LoadTexture = loadTextureFromPage): TroopTextures {
  return createTextureCache(load, { url: artUrl, prepare });
}
