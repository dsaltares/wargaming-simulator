import type { Mat } from "@wargaming/core/model/mat.ts";
import { RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from "three";
import { MATS } from "#/logic/mats.ts";

export type MatTextureState =
  | { status: "loading"; texture?: undefined }
  | { status: "ready"; texture: Texture }
  | { status: "failed"; texture?: undefined };

export type LoadTexture = (url: string) => Promise<Texture>;

export type MatTextures = {
  /** The mat's texture as far as it has loaded; the first call for a mat starts its load. */
  get(mat: Mat): MatTextureState;
  /** Calls `listener` whenever a mat's texture becomes ready or fails; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
};

const LOADING: MatTextureState = { status: "loading" };
const FAILED: MatTextureState = { status: "failed" };

const loadFromPage: LoadTexture = (url) => new TextureLoader().loadAsync(url);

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
export function createMatTextures(load: LoadTexture = loadFromPage): MatTextures {
  const states = new Map<Mat, MatTextureState>();
  const listeners = new Set<() => void>();
  const settle = (mat: Mat, state: MatTextureState) => {
    states.set(mat, state);
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    get(mat) {
      const known = states.get(mat);
      if (known !== undefined) {
        return known;
      }
      states.set(mat, LOADING);
      load(matTextureUrl(mat)).then(
        (texture) => settle(mat, { status: "ready", texture: prepare(texture, mat) }),
        () => settle(mat, FAILED),
      );
      return LOADING;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
