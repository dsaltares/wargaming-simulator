import { useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Mat } from "@wargaming/core/model/mat.ts";
import { useLayoutEffect, useRef } from "react";
import {
  type AmbientLight,
  Color,
  type DirectionalLight,
  LinearSRGBColorSpace,
  NeutralToneMapping,
  type Scene,
  type WebGLRenderer,
} from "three";
import { hexToLinear } from "#/logic/linear-colour.ts";
import { averageSkyLight, sunColour } from "#/logic/sky.ts";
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

function showSun(sun: DirectionalLight, mat: Mat): void {
  const { r, g, b } = sunColour(SKIES[mat]);
  sun.color.setRGB(r, g, b, LinearSRGBColorSpace);
  sun.intensity = SKIES[mat].sunStrength;
}

/** Calls `show` with the table's mat now and whenever it changes. Returns the unsubscribe. */
function followMat(store: GameStore, show: (mat: Mat) => void): () => void {
  let shown: Mat | null = null;
  const update = () => {
    const { mat } = store.getState().table;
    if (mat !== shown) {
      shown = mat;
      show(mat);
    }
  };
  update();
  return store.subscribe(update);
}

// req: sky.mats, light.sky
/**
 * Shows the mat's sky, its sun colour and its soft light, and switches them in the store's own
 * listener, so they change with `table.mat` before the next frame. Returns the detach function.
 */
function followMatSky({ scene, renderer, sun, store, invalidate }: SkyTarget): () => void {
  const maps = createSkyMaps(renderer);
  const unsubscribe = followMat(store, (mat) => {
    const { background, environment } = maps.of(mat);
    scene.background = background;
    scene.environment = environment;
    showSun(sun, mat);
    invalidate();
  });
  return () => {
    unsubscribe();
    scene.background = null;
    scene.environment = null;
    maps.dispose();
  };
}

/** The one view on the page owns it while advanced lighting is off. */
const PLAIN_BACKGROUND = new Color();

type PlainTarget = Omit<SkyTarget, "renderer"> & { ambient: AmbientLight };

/**
 * Without advanced lighting: the sky's horizon as a flat backdrop and its average light as an
 * ambient light, so nothing is baked. Tests mount the view this way to stay fast.
 */
function followMatColours({ scene, sun, ambient, store, invalidate }: PlainTarget): () => void {
  const unsubscribe = followMat(store, (mat) => {
    const { r, g, b } = hexToLinear(SKIES[mat].horizon);
    scene.background = PLAIN_BACKGROUND.setRGB(r, g, b, LinearSRGBColorSpace);
    const light = averageSkyLight(SKIES[mat]);
    ambient.color.setRGB(light.r, light.g, light.b, LinearSRGBColorSpace);
    showSun(sun, mat);
    invalidate();
  });
  return () => {
    unsubscribe();
    scene.background = null;
  };
}

type SceneLightingProps = {
  store: GameStore;
  /** Bakes each mat's sky as backdrop and soft light; flat colours when off. */
  enableAdvancedLighting: boolean;
};

// req: light.sun, light.sky, sky.mats
/** One sun fixed to the table, and the sky of the table's mat as backdrop and soft light. */
export function SceneLighting({ store, enableAdvancedLighting }: SceneLightingProps) {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const sun = useRef<DirectionalLight>(null);
  const ambient = useRef<AmbientLight>(null);
  useLayoutEffect(() => {
    const light = sun.current;
    if (light === null) {
      return undefined;
    }
    if (enableAdvancedLighting) {
      return followMatSky({ scene, renderer, sun: light, store, invalidate });
    }
    return ambient.current === null
      ? undefined
      : followMatColours({ scene, sun: light, ambient: ambient.current, store, invalidate });
  }, [scene, renderer, store, invalidate, enableAdvancedLighting]);
  const { x, y, z } = sunDirection();
  return (
    <>
      <directionalLight
        ref={sun}
        name={SUN_NAME}
        position={[x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE]}
      />
      {enableAdvancedLighting ? null : <ambientLight ref={ambient} />}
    </>
  );
}
