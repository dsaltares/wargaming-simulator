import type { TokenKind } from "@wargaming/core/model/tokens.ts";
import type { CanvasTexture } from "three";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";
import { discTexture, drawBadge, drawGlyph, fillDisc } from "./disc-art.ts";

const TEXTURE_SIZE = 128;
const GLYPH_SIZE = 64;
const textures = new Map<string, CanvasTexture>();

// req: token.discs
/** The count shown on a disc: none for 1. */
export function shownCount(count: number): string {
  return count > 1 ? String(count) : "";
}

function drawDisc(kind: TokenKind, count: number): CanvasTexture {
  return discTexture(TEXTURE_SIZE, (context) => {
    const { colour, glyph } = TOKEN_CATALOG[kind];
    fillDisc(context, TEXTURE_SIZE, colour);
    drawGlyph(context, TEXTURE_SIZE, glyph, GLYPH_SIZE);
    const text = shownCount(count);
    if (text !== "") {
      drawBadge(context, TEXTURE_SIZE, text);
    }
  });
}

// req: token.discs
/** A disc's top: the kind's symbol in white on its colour, the count in a badge above 1. */
export function tokenDiscTexture(kind: TokenKind, count: number): CanvasTexture {
  const key = `${kind}:${shownCount(count)}`;
  const cached = textures.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const texture = drawDisc(kind, count);
  textures.set(key, texture);
  return texture;
}
