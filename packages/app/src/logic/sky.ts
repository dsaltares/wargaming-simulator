import type { Mat } from "@wargaming/core/model/mat.ts";
import type { Vec3 } from "./camera.ts";
import { greyOf, hexToLinear, type LinearRgb, mixLinear, scaleLinear } from "./linear-colour.ts";
import { MATS } from "./mats.ts";
import { SKIES, SKY_GRADIENT, type Sky } from "./sky-colours.ts";

export type SkyWithGround = Sky & { ground: string };

/** The sine of the direction's angle above the horizon (y is up). */
function elevation({ x, y, z }: Vec3): number {
  const length = Math.hypot(x, y, z);
  return length === 0 ? 0 : y / length;
}

function colourAbove(sky: Sky, up: number): LinearRgb {
  return mixLinear(hexToLinear(sky.horizon), hexToLinear(sky.zenith), up ** SKY_GRADIENT.skyCurve);
}

function colourBelow(sky: SkyWithGround, down: number): LinearRgb {
  const { hazeBand, groundCurve } = SKY_GRADIENT;
  if (down < hazeBand) {
    return mixLinear(hexToLinear(sky.horizon), hexToLinear(sky.haze), down / hazeBand);
  }
  const towardsGround = ((down - hazeBand) / (1 - hazeBand)) ** groundCurve;
  return mixLinear(hexToLinear(sky.haze), hexToLinear(sky.ground), towardsGround);
}

// req: sky.mats
/** The mat's sky, with the mat's base colour (`mat.catalog`) as the ground below it. */
export function skyOfMat(mat: Mat): SkyWithGround {
  return { ...SKIES[mat], ground: MATS[mat].colour };
}

// req: sky.ground
/**
 * The background in a direction, without clouds, in linear components: from zenith to horizon
 * above, and below through haze to the mat's colour straight down.
 */
export function skyColour(sky: SkyWithGround, direction: Vec3): LinearRgb {
  const up = elevation(direction);
  return up >= 0 ? colourAbove(sky, up) : colourBelow(sky, -up);
}

// req: light.true-colours
/** The light the sky gives from a direction above the horizon: its colour mixed towards its grey. */
export function skyLightColour(sky: Sky, direction: Vec3): LinearRgb {
  return tintedLight(sky, colourAbove(sky, Math.max(0, elevation(direction))));
}

function tintedLight(sky: Sky, colour: LinearRgb): LinearRgb {
  return scaleLinear(mixLinear(greyOf(colour), colour, sky.lightTint), sky.lightStrength);
}

// req: light.true-colours
/**
 * The sky's light averaged over the upper half of the sky by solid angle. Solid angle is uniform
 * in the sine of the elevation, so the average is the integral of the light over it from 0 to 1,
 * and for a fade of `up ** curve` that is exact: horizon + (zenith − horizon) / (curve + 1).
 */
export function averageSkyLight(sky: Sky): LinearRgb {
  const share = 1 / (SKY_GRADIENT.skyCurve + 1);
  return tintedLight(sky, mixLinear(hexToLinear(sky.horizon), hexToLinear(sky.zenith), share));
}

export function sunColour(sky: Sky): LinearRgb {
  return hexToLinear(sky.sun);
}
