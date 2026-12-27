import type { Object3D, Scene, Texture, WebGLRenderer } from "three";
import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";
import { type ProbeGrid, probeCount } from "#/logic/probe-grid.ts";

export const BOUNCED_LIGHT_NAME = "bounced-light";

/** The cube camera's planes, in the scene's millimetres: the addon's defaults are for metres. */
const PROBE_NEAR = 1;
const PROBE_FAR = 20_000;

export type ProbeRange = { start: number; count: number };

export type BounceScene = {
  renderer: WebGLRenderer;
  scene: Scene;
  /** The sky's light version: probes see it instead of the background the player sees. */
  skyLight: Texture;
  /** Objects that receive bounced light but don't change it, hidden while probes render. */
  leftOut: readonly Object3D[];
};

/** Each range is worked out with a shadow map drawn without `leftOut`: redraw it before showing. */
export type ShadowMapStale = { shadowMapNeedsRedraw: true };

export type BouncedLight = {
  /** Lights the scene it is added to once its probes are worked out. */
  light: Object3D;
  probes: number;
  workOut(target: BounceScene, range: ProbeRange): ShadowMapStale;
  dispose(): void;
};

/** Hides what is left out and shows the sky's light; returns the function that undoes it. */
function prepare({ renderer, scene, skyLight, leftOut }: BounceScene): () => void {
  const { background, environment } = scene;
  const renderTarget = renderer.getRenderTarget();
  const cubeFace = renderer.getActiveCubeFace();
  const mipmapLevel = renderer.getActiveMipmapLevel();
  const visible = leftOut.map((object) => object.visible);
  for (const object of leftOut) {
    object.visible = false;
  }
  scene.background = skyLight;
  scene.environment = skyLight;
  return () => {
    leftOut.forEach((object, index) => {
      object.visible = visible[index] ?? object.visible;
    });
    scene.background = background;
    scene.environment = environment;
    renderer.setRenderTarget(renderTarget, cubeFace, mipmapLevel);
  };
}

// req: light.bounce
/**
 * Light bounced once off everything lit directly, in a grid of probes sized by `probeGrid`. The
 * grid is in core coordinates, z up; the scene is Three's, y up.
 */
export function createBouncedLight(grid: ProbeGrid): BouncedLight {
  const { centre, size, probes } = grid;
  const light = new LightProbeGridWebGL(size.x, size.z, size.y, probes.x, probes.z, probes.y);
  light.name = BOUNCED_LIGHT_NAME;
  light.position.set(centre.x, centre.z, -centre.y);
  return {
    light,
    probes: probeCount(grid),
    workOut(target, { start, count }) {
      const restore = prepare(target);
      try {
        // One pass holds the sky and everything lit directly: one bounce.
        light.bake(target.renderer, target.scene, {
          near: PROBE_NEAR,
          far: PROBE_FAR,
          pass: 0,
          start,
          count,
        });
      } finally {
        restore();
      }
      return { shadowMapNeedsRedraw: true };
    },
    dispose() {
      light.dispose();
    },
  };
}
