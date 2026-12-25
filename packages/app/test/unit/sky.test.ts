import type { Mat } from "@wargaming/core/model/mat.ts";
import { describe, expect, it } from "vitest";
import type { Vec3 } from "#/logic/camera.ts";
import { componentRatio, hexToLinear, type LinearRgb } from "#/logic/linear-colour.ts";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";
import { averageSkyLight, skyColour, skyLightColour, skyOfMat, sunColour } from "#/logic/sky.ts";
import { SKIES } from "#/logic/sky-colours.ts";

const DEGREE = Math.PI / 180;

function atElevation(degrees: number): Vec3 {
  return { x: Math.cos(degrees * DEGREE), y: Math.sin(degrees * DEGREE), z: 0 };
}

function luminance({ r, g, b }: LinearRgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const COMPONENTS = ["r", "g", "b"] as const;

function largest(colour: LinearRgb): keyof LinearRgb {
  return [...COMPONENTS].sort((a, b) => colour[b] - colour[a])[0] ?? "r";
}

function smallest(colour: LinearRgb): keyof LinearRgb {
  return [...COMPONENTS].sort((a, b) => colour[a] - colour[b])[0] ?? "r";
}

function look(mat: Mat) {
  const sky = SKIES[mat];
  return {
    zenith: hexToLinear(sky.zenith),
    horizon: hexToLinear(sky.horizon),
    haze: hexToLinear(sky.haze),
    clouds: sky.clouds,
  };
}

/** The light averaged over a fine grid of directions on the upper hemisphere, each weighted by its solid angle. */
function hemisphereAverage(light: (direction: Vec3) => LinearRgb): LinearRgb {
  const rings = 360;
  const sectors = 8;
  const sum = { r: 0, g: 0, b: 0 };
  let total = 0;
  for (let ring = 0; ring < rings; ring += 1) {
    const elevation = ((ring + 0.5) / rings) * (Math.PI / 2);
    const solidAngle = Math.cos(elevation);
    for (let sector = 0; sector < sectors; sector += 1) {
      const azimuth = (sector / sectors) * 2 * Math.PI;
      const { r, g, b } = light({
        x: Math.cos(elevation) * Math.cos(azimuth),
        y: Math.sin(elevation),
        z: Math.cos(elevation) * Math.sin(azimuth),
      });
      sum.r += r * solidAngle;
      sum.g += g * solidAngle;
      sum.b += b * solidAngle;
      total += solidAngle;
    }
  }
  return { r: sum.r / total, g: sum.g / total, b: sum.b / total };
}

describe("the mats' skies", () => {
  it("[sky.mats#catalogue] grass is clear blue with light clouds", () => {
    const grass = look("grass");
    expect(largest(grass.zenith)).toBe("b");
    expect(grass.clouds).toBeLessThanOrEqual(0.6);
  });

  it("[sky.mats#catalogue] grass-dirt is pale blue and hazy", () => {
    const grassDirt = look("grass-dirt");
    expect(largest(grassDirt.zenith)).toBe("b");
    expect(luminance(grassDirt.zenith)).toBeGreaterThan(luminance(look("grass").zenith));
    expect(luminance(grassDirt.haze)).toBeGreaterThan(luminance(look("grass").haze));
  });

  it("[sky.mats#catalogue] forest-floor is overcast and grey-green", () => {
    const forest = look("forest-floor");
    expect(forest.clouds).toBeGreaterThanOrEqual(0.75);
    expect(largest(forest.horizon)).toBe("g");
    expect(componentRatio(forest.zenith)).toBeLessThan(1.6);
  });

  it("[sky.mats#catalogue] wasteland is dusty yellow-grey", () => {
    const wasteland = look("wasteland");
    for (const colour of [wasteland.horizon, wasteland.haze]) {
      expect(largest(colour)).toBe("r");
      expect(smallest(colour)).toBe("b");
    }
    expect(componentRatio(wasteland.zenith)).toBeLessThan(1.6);
  });

  it("[sky.mats#catalogue] desert is deep blue over sandy haze, with few clouds", () => {
    const desert = look("desert");
    expect(largest(desert.zenith)).toBe("b");
    expect(luminance(desert.zenith)).toBeLessThan(luminance(look("grass").zenith));
    expect(largest(desert.haze)).toBe("r");
    expect(smallest(desert.haze)).toBe("b");
    expect(desert.clouds).toBeLessThanOrEqual(0.2);
  });

  it("[sky.mats#catalogue] snow is pale and overcast", () => {
    const snow = look("snow");
    expect(snow.clouds).toBeGreaterThanOrEqual(0.75);
    expect(luminance(snow.horizon)).toBeGreaterThan(0.75);
    expect(componentRatio(snow.horizon)).toBeLessThan(1.3);
  });

  it("[sky.mats#catalogue] volcanic is dark smoke over a red horizon", () => {
    const volcanic = look("volcanic");
    expect(luminance(volcanic.zenith)).toBeLessThan(0.05);
    expect(largest(volcanic.horizon)).toBe("r");
    expect(volcanic.horizon.r).toBeGreaterThan(3 * volcanic.horizon.b);
  });

  it("[sky.mats#catalogue] no two mats have the same sky colours", () => {
    const colours = MAT_ORDER.map((mat) => {
      const { zenith, horizon, haze, sun } = SKIES[mat];
      return [zenith, horizon, haze, sun].join();
    });
    expect(Object.keys(SKIES)).toEqual([...MAT_ORDER]);
    expect(new Set(colours).size).toBe(MAT_ORDER.length);
  });
});

describe("the ground below the sky", () => {
  it("[sky.ground#down] straight down is the mat's base colour", () => {
    for (const mat of MAT_ORDER) {
      expect(skyColour(skyOfMat(mat), { x: 0, y: -1, z: 0 }), mat).toEqual(
        hexToLinear(MATS[mat].colour),
      );
    }
    const desertDown = skyColour(skyOfMat("desert"), { x: 0, y: -2, z: 0 });
    expect(desertDown).toEqual(hexToLinear("#c2a177"));
  });

  it("[sky.ground#seam] 0.1° above and below the horizon differ by at most 0.02", () => {
    for (const mat of MAT_ORDER) {
      const above = skyColour(skyOfMat(mat), atElevation(0.1));
      const below = skyColour(skyOfMat(mat), atElevation(-0.1));
      for (const component of COMPONENTS) {
        expect(Math.abs(above[component] - below[component]), mat).toBeLessThanOrEqual(0.02);
      }
    }
  });
});

describe("the light of the skies", () => {
  it("[light.true-colours#mats] sun colours and average sky lights are close to white", () => {
    for (const mat of MAT_ORDER) {
      const sky = SKIES[mat];
      expect(componentRatio(sunColour(sky)), `${mat} sun`).toBeLessThanOrEqual(1.6);
      expect(componentRatio(averageSkyLight(sky)), `${mat} sky`).toBeLessThanOrEqual(1.6);
    }
  });

  it("[light.true-colours#mats] the average sky light is taken over the upper half by solid angle", () => {
    for (const mat of MAT_ORDER) {
      const sky = SKIES[mat];
      const average = averageSkyLight(sky);
      const integrated = hemisphereAverage((direction) => skyLightColour(sky, direction));
      for (const component of COMPONENTS) {
        expect(average[component], mat).toBeCloseTo(integrated[component], 4);
      }
    }
  });

  it("[light.true-colours#mats] the sky's light is greyer than the sky looks", () => {
    const volcanic = SKIES.volcanic;
    const looks = skyColour(skyOfMat("volcanic"), atElevation(5));
    const lights = skyLightColour(volcanic, atElevation(5));
    expect(componentRatio(lights)).toBeLessThan(componentRatio(looks));
  });
});
