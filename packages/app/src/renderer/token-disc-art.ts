import type { TokenKind } from "@wargaming/core/model/tokens.ts";
import { CanvasTexture, SRGBColorSpace } from "three";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";
import { TOKEN_BADGE_COLOUR, TOKEN_INK_COLOUR } from "./colours.ts";

const TEXTURE_SIZE = 128;
const GLYPH_VIEW_BOX = 24;
const GLYPH_SIZE = 64;
const BADGE_RADIUS = 22;
/** The badge's centre, inside the disc's top-right edge. */
const BADGE_CENTRE = { x: 92, y: 36 };
const textures = new Map<string, CanvasTexture>();

// req: token.discs
/** The count shown on a disc: none for 1. */
export function shownCount(count: number): string {
  return count > 1 ? String(count) : "";
}

function drawGlyph(context: CanvasRenderingContext2D, glyph: string): void {
  const offset = (TEXTURE_SIZE - GLYPH_SIZE) / 2;
  context.save();
  context.translate(offset, offset);
  context.scale(GLYPH_SIZE / GLYPH_VIEW_BOX, GLYPH_SIZE / GLYPH_VIEW_BOX);
  context.fillStyle = TOKEN_INK_COLOUR;
  context.fill(new Path2D(glyph));
  context.restore();
}

function drawBadge(context: CanvasRenderingContext2D, text: string): void {
  context.beginPath();
  context.arc(BADGE_CENTRE.x, BADGE_CENTRE.y, BADGE_RADIUS, 0, 2 * Math.PI);
  context.fillStyle = TOKEN_BADGE_COLOUR;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = TOKEN_INK_COLOUR;
  context.stroke();
  context.fillStyle = TOKEN_INK_COLOUR;
  context.font = `bold ${text.length > 1 ? 22 : 28}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, BADGE_CENTRE.x, BADGE_CENTRE.y);
}

function drawDisc(kind: TokenKind, count: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  if (context !== null) {
    const { colour, glyph } = TOKEN_CATALOG[kind];
    context.fillStyle = colour;
    context.beginPath();
    context.arc(TEXTURE_SIZE / 2, TEXTURE_SIZE / 2, TEXTURE_SIZE / 2, 0, 2 * Math.PI);
    context.fill();
    drawGlyph(context, glyph);
    const text = shownCount(count);
    if (text !== "") {
      drawBadge(context, text);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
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
