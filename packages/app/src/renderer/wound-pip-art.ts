import { CanvasTexture, SRGBColorSpace } from "three";
import { WOUND_COLOUR, WOUND_INK_COLOUR } from "./colours.ts";

const TEXTURE_SIZE = 64;
const textures = new Map<number, CanvasTexture>();

function drawWounds(wounds: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  const text = String(wounds);
  if (context !== null) {
    context.fillStyle = WOUND_COLOUR;
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.fillStyle = WOUND_INK_COLOUR;
    context.font = `bold ${(text.length > 1 ? 0.5 : 0.65) * TEXTURE_SIZE}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, TEXTURE_SIZE / 2, TEXTURE_SIZE / 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// req: token.pips
/** The pip's top: the number of wounds in white on red, drawn once per number. */
export function woundsTexture(wounds: number): CanvasTexture {
  const cached = textures.get(wounds);
  if (cached !== undefined) {
    return cached;
  }
  const texture = drawWounds(wounds);
  textures.set(wounds, texture);
  return texture;
}
