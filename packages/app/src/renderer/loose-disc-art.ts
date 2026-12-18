import type { LooseKind } from "@wargaming/core/model/loose-tokens.ts";
import type { CanvasTexture } from "three";
import { LOOSE_CATALOG } from "#/logic/loose-catalog.ts";
import { discTexture, drawBadge, drawGlyph, drawRing, fillDisc } from "./disc-art.ts";

const TEXTURE_SIZE = 256;
const GLYPH_SIZE = 128;
const RING_INSET = 12;
const RING_WIDTH = 10;
const textures = new Map<string, CanvasTexture>();

// req: loose.render
/** The number shown on a loose disc: none when the token has none. */
export function shownNumber(number: number | undefined): string {
  return number === undefined ? "" : String(number);
}

function drawDisc(kind: LooseKind, number: number | undefined): CanvasTexture {
  return discTexture(TEXTURE_SIZE, (context) => {
    const { colour, glyph } = LOOSE_CATALOG[kind];
    fillDisc(context, TEXTURE_SIZE, colour);
    drawRing(context, TEXTURE_SIZE, RING_INSET, RING_WIDTH);
    drawGlyph(context, TEXTURE_SIZE, glyph, GLYPH_SIZE);
    const text = shownNumber(number);
    if (text !== "") {
      drawBadge(context, TEXTURE_SIZE, text);
    }
  });
}

// req: loose.render
/** A loose disc's top: a white ring and the kind's symbol on its colour, the number in a badge. */
export function looseDiscTexture(kind: LooseKind, number: number | undefined): CanvasTexture {
  const key = `${kind}:${shownNumber(number)}`;
  const cached = textures.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const texture = drawDisc(kind, number);
  textures.set(key, texture);
  return texture;
}
