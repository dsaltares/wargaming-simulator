import {
  FloatType,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { afterAll, describe, expect, it } from "vitest";
import { type SkyWithGround, skyColour, skyOfMat } from "#/logic/sky.ts";
import { createSkyDome, disposeSkyDome } from "#/renderer/lighting/sky-dome.ts";

const DEGREE = Math.PI / 180;
const ELEVATIONS = [89, 40, 3, -3, -10, -40, -89];
const COMPONENTS = ["r", "g", "b"] as const;

const renderer = new WebGLRenderer({ canvas: document.createElement("canvas") });
const target = new WebGLRenderTarget(1, 1, { type: FloatType, format: RGBAFormat });

afterAll(() => {
  target.dispose();
  renderer.dispose();
});

function directionAt(degrees: number): Vector3 {
  return new Vector3(
    Math.cos(degrees * DEGREE) * 0.6,
    Math.sin(degrees * DEGREE),
    Math.cos(degrees * DEGREE) * 0.8,
  );
}

/** The dome's colour in one direction: a 1 × 1 render through a narrow camera at its centre. */
function drawnColour(scene: Scene, direction: Vector3) {
  const camera = new PerspectiveCamera(0.1, 1, 0.1, 100);
  camera.up.set(1, 0, 0);
  camera.lookAt(direction);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const pixel = new Float32Array(4);
  renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
  return { r: pixel[0] ?? 0, g: pixel[1] ?? 0, b: pixel[2] ?? 0 };
}

/** Each component of the dome's colour in the direction, drawn and as `skyColour` gives it. */
function compare(sky: SkyWithGround, elevation: number) {
  const dome = createSkyDome(sky, "look");
  const direction = directionAt(elevation);
  const drawn = drawnColour(new Scene().add(dome), direction);
  disposeSkyDome(dome);
  const expected = skyColour(sky, direction);
  return COMPONENTS.map((component) => ({
    drawn: drawn[component],
    expected: expected[component],
  }));
}

describe("the sky dome", () => {
  it("[sky.ground] draws the colours of skyColour, which clouds only change above the horizon", () => {
    const cases = (["grass", "volcanic"] as const).flatMap((mat) => {
      const sky = skyOfMat(mat);
      const clear = ELEVATIONS.map((elevation) => compare({ ...sky, clouds: 0 }, elevation));
      const cloudy = ELEVATIONS.filter((elevation) => elevation < 0).map((elevation) =>
        compare({ ...sky, clouds: 1 }, elevation),
      );
      return [...clear, ...cloudy].flat();
    });

    for (const { drawn, expected } of cases) {
      expect(drawn).toBeCloseTo(expected, 2);
    }
  });
});
