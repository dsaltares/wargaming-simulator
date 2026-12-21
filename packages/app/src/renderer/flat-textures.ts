import type { Look } from "@wargaming/core/model/look.ts";
import { useSyncExternalStore } from "react";
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
import { lookTile, TRIUMPH_ATLAS_PATH } from "#/logic/triumph-flats.ts";

// Prototype: the Triumph! flats, one canvas texture per look and colour, cut from one atlas.
let atlas: HTMLImageElement | "loading" | "failed" | undefined;
const textures = new Map<string, Texture>();
const listeners = new Set<() => void>();
let version = 0;

function loadAtlas() {
  atlas = "loading";
  const image = new Image();
  image.decoding = "async";
  image.onload = () => settle(image);
  image.onerror = () => settle("failed");
  image.src = `${import.meta.env.BASE_URL}${TRIUMPH_ATLAS_PATH}`;
}

function settle(state: HTMLImageElement | "failed") {
  atlas = state;
  version += 1;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function cut(image: HTMLImageElement, look: Look): Texture | undefined {
  const tile = lookTile(look.id);
  if (tile === undefined) {
    return undefined;
  }
  const canvas = document.createElement("canvas");
  canvas.width = tile.w;
  canvas.height = tile.h;
  const context = canvas.getContext("2d");
  if (context === null) {
    return undefined;
  }
  context.fillStyle = look.colour;
  context.fillRect(0, 0, tile.w, tile.h);
  context.drawImage(image, tile.x, tile.y, tile.w, tile.h, 0, 0, tile.w, tile.h);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.name = `flat:${look.id}:${look.colour}`;
  return texture;
}

function flatTexture(look: Look | undefined): Texture | undefined {
  if (look === undefined) {
    return undefined;
  }
  if (atlas === undefined) {
    loadAtlas();
  }
  if (!(atlas instanceof HTMLImageElement)) {
    return undefined;
  }
  const key = `${look.id}|${look.colour}`;
  const known = textures.get(key);
  if (known !== undefined) {
    return known;
  }
  const texture = cut(atlas, look);
  if (texture !== undefined) {
    textures.set(key, texture);
  }
  return texture;
}

/** The stand's flat as far as the atlas has loaded: undefined until then, or for no look. */
export function useFlatTexture(look: Look | undefined): Texture | undefined {
  useSyncExternalStore(subscribe, () => version);
  return flatTexture(look);
}
