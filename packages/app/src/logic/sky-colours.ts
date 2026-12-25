import type { Mat } from "@wargaming/core/model/mat.ts";

export type Sky = {
  zenith: string;
  horizon: string;
  haze: string;
  /** Cloud cover, from 0 (clear) to 1 (overcast). */
  clouds: number;
  sun: string;
  sunStrength: number;
  /** How strongly the sky lights the shade. */
  lightStrength: number;
  /** How much of the sky's own colour its light keeps, from 0 (grey) to 1 (as it looks). */
  lightTint: number;
};

// req: sky.mats
export const SKIES: Record<Mat, Sky> = {
  grass: {
    zenith: "#4f8fd0",
    horizon: "#cfe0ea",
    haze: "#b9c6b0",
    clouds: 0.55,
    sun: "#fff0d8",
    sunStrength: 3.4,
    lightStrength: 1,
    lightTint: 0.5,
  },
  "grass-dirt": {
    zenith: "#6a9fd0",
    horizon: "#dde3dc",
    haze: "#c9c7a6",
    clouds: 0.4,
    sun: "#fff0d8",
    sunStrength: 3.4,
    lightStrength: 1,
    lightTint: 0.6,
  },
  "forest-floor": {
    zenith: "#7d9196",
    horizon: "#c9d2c8",
    haze: "#a9ada0",
    clouds: 0.85,
    sun: "#fff6e6",
    sunStrength: 2.8,
    lightStrength: 1.1,
    lightTint: 0.8,
  },
  wasteland: {
    zenith: "#8f9aa0",
    horizon: "#ddd2b4",
    haze: "#bfb08c",
    clouds: 0.5,
    sun: "#fff0d4",
    sunStrength: 3.2,
    lightStrength: 1,
    lightTint: 0.8,
  },
  desert: {
    zenith: "#3f86cc",
    horizon: "#f0dcb8",
    haze: "#e6d0a8",
    clouds: 0.15,
    sun: "#ffeed0",
    sunStrength: 3.6,
    lightStrength: 1,
    lightTint: 0.5,
  },
  snow: {
    zenith: "#8fa6bb",
    horizon: "#e4e9ee",
    haze: "#dde3e8",
    clouds: 0.8,
    sun: "#f8f6ff",
    sunStrength: 2.6,
    lightStrength: 1.2,
    lightTint: 0.8,
  },
  volcanic: {
    zenith: "#33262a",
    horizon: "#b5583a",
    haze: "#6e3d2e",
    clouds: 0.7,
    sun: "#ffecd6",
    sunStrength: 3.4,
    lightStrength: 1.4,
    lightTint: 0.2,
  },
};

// req: sky.ground
/** The shape of every sky's gradient, as sines of the angle above or below the horizon. */
export const SKY_GRADIENT = {
  /** Exponent of the fade from horizon to zenith: below 1 the horizon colour stays near the horizon. */
  skyCurve: 0.8,
  /** How far below the horizon the horizon colour has faded into the haze. */
  hazeBand: 0.15,
  /** Exponent of the fade from haze to the mat's colour straight down. */
  groundCurve: 0.6,
};

// req: sky.mats
/** How the clouds look. They are still: the sky never animates. */
export const SKY_CLOUDS = {
  /** The cloud colour, before shading. */
  colour: "#ffffff",
  /** How far a cloud's colour goes from the horizon colour towards `colour`. */
  brightness: 0.7,
  /** How much a full overcast darkens the clouds. */
  overcastShade: 0.35,
  /** Noise cells per unit of the cloud layer: larger means smaller clouds. */
  scale: 2.5,
  /** How soft a cloud's edge is, in noise units. */
  softness: 0.25,
  /** The sine of the elevation below which clouds fade out towards the horizon. */
  fadeBand: 0.3,
};
