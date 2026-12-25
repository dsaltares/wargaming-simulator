import { useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Mat } from "@wargaming/core/model/mat.ts";
import { useLayoutEffect, useRef } from "react";
import {
  type DirectionalLight,
  LinearSRGBColorSpace,
  NeutralToneMapping,
  type Scene,
  type WebGLRenderer,
} from "three";
import { sunColour } from "#/logic/sky.ts";
import { SKIES } from "#/logic/sky-colours.ts";
import { sunDirection } from "#/logic/sun.ts";
import { createSkyMaps } from "./sky-maps.ts";

export const SUN_NAME = "sun";

/** Any distance: only the direction from the table matters for a directional light. */
const SUN_DISTANCE = 3000;

/** The renderer settings of the game view: ACES turned player reds pink, AgX greys them. */
export const VIEW_TONE_MAPPING = { toneMapping: NeutralToneMapping, toneMappingExposure: 1.1 };

type SkyTarget = {
  scene: Scene;
  renderer: WebGLRenderer;
  sun: DirectionalLight;
  store: GameStore;
  invalidate: () => void;
};

// req: sky.mats, light.sky
/**
 * Shows the mat's sky, its sun colour and its soft light, and switches them in the store's own
 * listener, so they change with `table.mat` before the next frame. Returns the detach function.
 */
function followMatSky({ scene, renderer, sun, store, invalidate }: SkyTarget): () => void {
  const maps = createSkyMaps(renderer);
  let shown: Mat | null = null;
  const show = () => {
    const { mat } = store.getState().table;
    if (mat === shown) {
      return;
    }
    shown = mat;
    const { background, environment } = maps.of(mat);
    scene.background = background;
    scene.environment = environment;
    const { r, g, b } = sunColour(SKIES[mat]);
    sun.color.setRGB(r, g, b, LinearSRGBColorSpace);
    sun.intensity = SKIES[mat].sunStrength;
    invalidate();
  };
  show();
  const unsubscribe = store.subscribe(show);
  return () => {
    unsubscribe();
    scene.background = null;
    scene.environment = null;
    maps.dispose();
  };
}

// req: light.sun, light.sky, sky.mats
/** One sun fixed to the table, and the sky of the table's mat as backdrop and soft light. */
export function SceneLighting({ store }: { store: GameStore }) {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const sun = useRef<DirectionalLight>(null);
  useLayoutEffect(() => {
    const light = sun.current;
    return light === null
      ? undefined
      : followMatSky({ scene, renderer, sun: light, store, invalidate });
  }, [scene, renderer, store, invalidate]);
  const { x, y, z } = sunDirection();
  return (
    <directionalLight
      ref={sun}
      name={SUN_NAME}
      position={[x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE]}
    />
  );
}
