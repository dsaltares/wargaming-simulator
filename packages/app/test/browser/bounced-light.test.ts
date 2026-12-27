import {
  BoxGeometry,
  Color,
  DirectionalLight,
  FloatType,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { afterAll, describe, expect, it } from "vitest";
import type { ProbeGrid } from "#/logic/probe-grid.ts";
import { type BouncedLight, createBouncedLight } from "#/renderer/lighting/bounced-light.ts";
import { createSkyMaps } from "#/renderer/lighting/sky-maps.ts";

const WALL_FACE = 10;
const PROBE_HEIGHT = 50;
const CELL = 40;
const PROBES_ALONG = 26;

const renderer = new WebGLRenderer({ canvas: document.createElement("canvas") });
const target = new WebGLRenderTarget(1, 1, { type: FloatType, format: RGBAFormat });
const skyMaps = createSkyMaps(renderer);
const skyLight = skyMaps.of("grass").environment;

afterAll(() => {
  skyMaps.dispose();
  target.dispose();
  renderer.dispose();
});

/** One row of probes running away from the wall's sunlit face, the nearest 20 mm from it. */
const GRID: ProbeGrid = {
  centre: { x: 0, y: -WALL_FACE - (PROBES_ALONG * CELL) / 2, z: PROBE_HEIGHT },
  size: { x: 200, y: PROBES_ALONG * CELL, z: 2 * PROBE_HEIGHT },
  probes: { x: 1, y: PROBES_ALONG, z: 1 },
};

function standard(colour: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: colour, roughness: 1, metalness: 0 });
}

/** A white ground and a red wall whose sunlit side faces +z, 10 mm from the origin. */
function redWallScene(): Scene {
  const scene = new Scene();
  const ground = new Mesh(new PlaneGeometry(3000, 3000), standard(0xffffff));
  ground.rotation.x = -Math.PI / 2;
  const wall = new Mesh(new BoxGeometry(400, 200, 2 * WALL_FACE), standard(0xcc2222));
  wall.position.y = 100;
  const sun = new DirectionalLight(0xffffff, 3);
  sun.position.set(0, 1000, 1500);
  scene.add(ground, wall, sun, sun.target);
  return scene;
}

/** The light arriving `distance` mm in front of the wall, on a white patch facing it. */
function lightArriving(bounced: BouncedLight, distance: number) {
  const scene = new Scene();
  const patch = new Mesh(new PlaneGeometry(4, 4), standard(0xffffff));
  patch.rotation.y = Math.PI;
  patch.position.set(0, PROBE_HEIGHT, WALL_FACE + distance);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0, PROBE_HEIGHT, WALL_FACE + distance - 5);
  camera.lookAt(patch.position);
  const parent = bounced.light.parent;
  scene.add(patch, bounced.light);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  parent?.add(bounced.light);
  const pixel = new Float32Array(4);
  renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
  return { r: pixel[0] ?? 0, g: pixel[1] ?? 0, b: pixel[2] ?? 0 };
}

function redness({ r, g, b }: { r: number; g: number; b: number }): number {
  return r / (r + g + b);
}

function workedOut(ranges: readonly number[]): BouncedLight {
  const bounced = createBouncedLight(GRID);
  const scene = redWallScene();
  ranges.forEach((start, index) => {
    const end = ranges[index + 1] ?? bounced.probes;
    bounced.workOut({ renderer, scene, skyLight, leftOut: [] }, { start, count: end - start });
  });
  return bounced;
}

type Snapshot = {
  visible: boolean[];
  background: Scene["background"];
  environment: Scene["environment"];
  renderTarget: WebGLRenderTarget | null;
};

function snapshot(scene: Scene, leftOut: readonly Object3D[]): Snapshot {
  return {
    visible: leftOut.map((object) => object.visible),
    background: scene.background,
    environment: scene.environment,
    renderTarget: renderer.getRenderTarget(),
  };
}

describe("bounced light", () => {
  it("[light.bounce#colour] the light 20 mm in front of a sunlit red wall is redder than 1000 mm away", () => {
    const bounced = workedOut([0]);

    const near = lightArriving(bounced, 20);
    const far = lightArriving(bounced, 1000);
    bounced.dispose();

    expect(near.r).toBeGreaterThan(0);
    expect(far.r).toBeGreaterThan(0);
    expect(redness(near)).toBeGreaterThan(redness(far));
  });

  it("[light.bounce] working a grid out in several ranges gives the same result as in one", () => {
    const whole = workedOut([0]);
    const ranged = workedOut([0, 5, 6, 17]);

    for (let probe = 0; probe < PROBES_ALONG; probe += 1) {
      const distance = CELL / 2 + probe * CELL;
      const one = lightArriving(whole, distance);
      const several = lightArriving(ranged, distance);
      expect(several.r).toBeCloseTo(one.r, 5);
      expect(several.g).toBeCloseTo(one.g, 5);
      expect(several.b).toBeCloseTo(one.b, 5);
    }
    whole.dispose();
    ranged.dispose();
  });

  it("[light.bounce] leaves visibility, background, environment and render target as they were, also when it throws", () => {
    const scene = redWallScene();
    const shown = new Mesh(new BoxGeometry(10, 10, 10), standard(0x00ff00));
    const hidden = new Mesh(new BoxGeometry(10, 10, 10), standard(0x0000ff));
    hidden.visible = false;
    scene.add(shown, hidden);
    scene.background = new Color(0x123456);
    scene.environment = null;
    const leftOut = [shown, hidden];
    const before = snapshot(scene, leftOut);
    const bounced = createBouncedLight(GRID);
    const bounceScene = { renderer, scene, skyLight, leftOut };
    renderer.setRenderTarget(target);
    const targetBefore = snapshot(scene, leftOut);

    const result = bounced.workOut(bounceScene, { start: 0, count: bounced.probes });
    const afterWork = snapshot(scene, leftOut);
    expect(() => bounced.workOut(bounceScene, { start: 1, count: bounced.probes })).toThrow();
    const afterThrow = snapshot(scene, leftOut);
    renderer.setRenderTarget(null);
    bounced.dispose();

    expect(result).toEqual({ shadowMapNeedsRedraw: true });
    expect(afterWork).toEqual(targetBefore);
    expect(afterThrow).toEqual(targetBefore);
    expect(targetBefore).toEqual({ ...before, renderTarget: target });
  });

  it("[light.bounce] disposing a grid frees its textures", () => {
    workedOut([0]).dispose();
    const before = renderer.info.memory.textures;
    const bounced = workedOut([0]);
    const held = renderer.info.memory.textures;

    bounced.dispose();

    expect(held).toBeGreaterThan(before);
    expect(renderer.info.memory.textures).toBe(before);
  });
});
