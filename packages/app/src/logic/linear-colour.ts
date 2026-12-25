export type LinearRgb = { r: number; g: number; b: number };

const HEX_COLOUR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/** A `#rrggbb` sRGB colour as linear components from 0 to 1. */
export function hexToLinear(hex: string): LinearRgb {
  const match = HEX_COLOUR.exec(hex);
  if (match === null) {
    throw new Error(`Not a #rrggbb colour: ${hex}`);
  }
  const [r, g, b] = match.slice(1).map((pair) => srgbToLinear(Number.parseInt(pair, 16) / 255));
  return { r: r ?? 0, g: g ?? 0, b: b ?? 0 };
}

export function mixLinear(from: LinearRgb, to: LinearRgb, amount: number): LinearRgb {
  return {
    r: from.r * (1 - amount) + to.r * amount,
    g: from.g * (1 - amount) + to.g * amount,
    b: from.b * (1 - amount) + to.b * amount,
  };
}

export function scaleLinear(colour: LinearRgb, factor: number): LinearRgb {
  return { r: colour.r * factor, g: colour.g * factor, b: colour.b * factor };
}

/** The largest linear component divided by the smallest. */
export function componentRatio({ r, g, b }: LinearRgb): number {
  return Math.max(r, g, b) / Math.min(r, g, b);
}

/** The colour's relative luminance (Rec. 709 weights) as a neutral grey. */
export function greyOf({ r, g, b }: LinearRgb): LinearRgb {
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { r: luminance, g: luminance, b: luminance };
}
