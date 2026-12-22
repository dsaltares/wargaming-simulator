import { type Texture, TextureLoader } from "three";

export type TextureState =
  | { status: "loading"; texture?: undefined }
  | { status: "ready"; texture: Texture }
  | { status: "failed"; texture?: undefined };

export type LoadTexture = (url: string) => Promise<Texture>;

export type TextureCache<Key> = {
  /** The key's texture as far as it has loaded; the first call for a URL starts its load. */
  get(key: Key): TextureState;
  /** Calls `listener` whenever a texture becomes ready or fails; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
};

/** Where a key's texture is, and how it is made ready once loaded. */
export type TextureSource<Key> = {
  url: (key: Key) => string;
  prepare: (texture: Texture, key: Key) => Texture;
};

const LOADING: TextureState = { status: "loading" };
const FAILED: TextureState = { status: "failed" };

export const loadTextureFromPage: LoadTexture = (url) => new TextureLoader().loadAsync(url);

// req: mat.fallback, troop.art-fallback
/** A page-long cache of textures by URL: each is loaded at most once, and never retried. */
export function createTextureCache<Key>(
  load: LoadTexture,
  { url, prepare }: TextureSource<Key>,
): TextureCache<Key> {
  const states = new Map<string, TextureState>();
  const listeners = new Set<() => void>();
  const settle = (at: string, state: TextureState) => {
    states.set(at, state);
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    get(key) {
      const at = url(key);
      const known = states.get(at);
      if (known !== undefined) {
        return known;
      }
      states.set(at, LOADING);
      load(at).then(
        (texture) => settle(at, { status: "ready", texture: prepare(texture, key) }),
        () => settle(at, FAILED),
      );
      return LOADING;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
