import type { Mat } from "@wargaming/core/model/mat.ts";
import {
  CubeCamera,
  HalfFloatType,
  PMREMGenerator,
  Scene,
  type Texture,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { skyOfMat } from "#/logic/sky.ts";
import { createSkyDome, disposeSkyDome, SKY_DOME_RADIUS, type SkyVersion } from "./sky-dome.ts";

const BACKGROUND_SIZE = 1024;
const NEAR = SKY_DOME_RADIUS / 10;
const FAR = SKY_DOME_RADIUS * 10;

/** A mat's sky as the background the player sees and as the soft light of `scene.environment`. */
export type SkyMaps = { background: Texture; environment: Texture };

type Targets = { background: WebGLCubeRenderTarget; environment: WebGLRenderTarget };

function drawDome<T>(mat: Mat, version: SkyVersion, draw: (scene: Scene) => T): T {
  const scene = new Scene();
  const dome = createSkyDome(skyOfMat(mat), version);
  scene.add(dome);
  const drawn = draw(scene);
  disposeSkyDome(dome);
  return drawn;
}

function bake(renderer: WebGLRenderer, mat: Mat): Targets {
  const background = new WebGLCubeRenderTarget(BACKGROUND_SIZE, { type: HalfFloatType });
  background.texture.name = `sky:${mat}`;
  drawDome(mat, "look", (scene) => new CubeCamera(NEAR, FAR, background).update(renderer, scene));
  const generator = new PMREMGenerator(renderer);
  const environment = drawDome(mat, "light", (scene) => generator.fromScene(scene, 0, NEAR, FAR));
  generator.dispose();
  environment.texture.name = `sky-light:${mat}`;
  return { background, environment };
}

// req: light.sky, sky.mats
/** Each mat's sky, drawn the first time it is asked for and kept until `dispose`. */
export function createSkyMaps(renderer: WebGLRenderer) {
  const baked = new Map<Mat, Targets>();
  return {
    of(mat: Mat): SkyMaps {
      const targets = baked.get(mat) ?? bake(renderer, mat);
      baked.set(mat, targets);
      return { background: targets.background.texture, environment: targets.environment.texture };
    },
    dispose(): void {
      for (const { background, environment } of baked.values()) {
        background.dispose();
        environment.dispose();
      }
      baked.clear();
    },
  };
}
