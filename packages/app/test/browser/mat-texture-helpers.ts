import { DataTexture, type Texture } from "three";
import type { LoadTexture } from "#/renderer/texture-cache.ts";

/** A 1 × 1 white texture, ready at once: browser tests never fetch the real mats or troop art. */
export function fakeTexture(): Texture {
  const texture = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

export const loadFakeTexture: LoadTexture = () => Promise.resolve(fakeTexture());

/** A loader that records each URL asked for and fails at once for those ending in `failing`. */
export function recordingLoader(failing: readonly string[] = []) {
  const urls: string[] = [];
  const load: LoadTexture = (url) => {
    urls.push(url);
    return failing.some((end) => url.endsWith(end))
      ? Promise.reject(new Error(`No texture at ${url}`))
      : loadFakeTexture(url);
  };
  return { urls, load };
}
