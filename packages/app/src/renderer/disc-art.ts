import { CanvasTexture, SRGBColorSpace } from "three";
import { TOKEN_BADGE_COLOUR, TOKEN_INK_COLOUR } from "./colours.ts";

const GLYPH_VIEW_BOX = 24;
/** Badge geometry on a 128 px disc, scaled to the canvas. */
const BADGE_RADIUS = 22;
const BADGE_CENTRE = { x: 92, y: 36 };
const BADGE_BASE_SIZE = 128;

// req: token.discs, loose.render
/** A square canvas texture of `size` px, filled by `draw` with a 2D context. */
export function discTexture(
  size: number,
  draw: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context !== null) {
    draw(context);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function fillDisc(context: CanvasRenderingContext2D, size: number, colour: string): void {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2, 0, 2 * Math.PI);
  context.fill();
}

/** A white ring `width` px wide, `inset` px inside the disc's edge. */
export function drawRing(
  context: CanvasRenderingContext2D,
  size: number,
  inset: number,
  width: number,
): void {
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - inset - width / 2, 0, 2 * Math.PI);
  context.lineWidth = width;
  context.strokeStyle = TOKEN_INK_COLOUR;
  context.stroke();
}

/** The glyph in white, `glyphSize` px across, centred on the disc. */
export function drawGlyph(
  context: CanvasRenderingContext2D,
  size: number,
  glyph: string,
  glyphSize: number,
): void {
  const offset = (size - glyphSize) / 2;
  context.save();
  context.translate(offset, offset);
  context.scale(glyphSize / GLYPH_VIEW_BOX, glyphSize / GLYPH_VIEW_BOX);
  context.fillStyle = TOKEN_INK_COLOUR;
  context.fill(new Path2D(glyph));
  context.restore();
}

/** The text in a dark badge inside the disc's top-right edge. */
export function drawBadge(context: CanvasRenderingContext2D, size: number, text: string): void {
  const scale = size / BADGE_BASE_SIZE;
  const x = BADGE_CENTRE.x * scale;
  const y = BADGE_CENTRE.y * scale;
  context.beginPath();
  context.arc(x, y, BADGE_RADIUS * scale, 0, 2 * Math.PI);
  context.fillStyle = TOKEN_BADGE_COLOUR;
  context.fill();
  context.lineWidth = 3 * scale;
  context.strokeStyle = TOKEN_INK_COLOUR;
  context.stroke();
  context.fillStyle = TOKEN_INK_COLOUR;
  context.font = `bold ${(text.length > 1 ? 22 : 28) * scale}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, x, y);
}
