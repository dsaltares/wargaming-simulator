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
  PCFShadowMap,
  type Scene,
  type WebGLRenderer,
} from "three";
import { hexToLinear } from "#/logic/linear-colour.ts";
import { GROUND_DEPTH, SUN_DISTANCE, shadowArea } from "#/logic/shadow-area.ts";
import { averageSkyLight, sunColour } from "#/logic/sky.ts";
import { SKIES } from "#/logic/sky-colours.ts";
import { sunDirection } from "#/logic/sun.ts";
import { NO_RAYCAST } from "#/renderer/no-raycast.ts";
import { createSkyMaps } from "./sky-maps.ts";

export const SUN_NAME = "sun";
export const GROUND_NAME = "sky-ground";

/** Wide enough to reach past any shadow on the largest table, in mm. */
const GROUND_SIZE = 20000;
const GROUND_SHADOW_OPACITY = 0.35;

// req: light.shadow-area
/** 4096² over the largest table is about 1.4 mm per texel. */
export const SHADOW_MAP_SIZE = 4096;
const SHADOW_SOFTNESS = 4;
/** A base is only 3 mm tall: a larger bias loses its shadow. */
const SHADOW_NORMAL_BIAS = 0.6;

/** The renderer settings of the game view: ACES turned player reds pink, AgX greys them. */
export const VIEW_TONE_MAPPING = { toneMapping: NeutralToneMapping, toneMappingExposure: 1.1 };
// req: light.shadow-area, light.shadow-follow
/**
 * `PCFSoftShadowMap` was removed from Three; `radius` softens the PCF one. The map is kept between
 * frames and redrawn only when `useShadowUpdate` asks.
 */
export const VIEW_SHADOWS = { enabled: true, type: PCFShadowMap, autoUpdate: false };

type SkyTarget = {
  scene: Scene;
  renderer: WebGLRenderer;
  sun: DirectionalLight;
  store: GameStore;
  invalidate: () => void;
  /** Leaves `scene.background` to its owner. */
  keepBackground: boolean;
};

function showSun(sun: DirectionalLight, mat: Mat): void {
  const { r, g, b } = sunColour(SKIES[mat]);
  sun.color.setRGB(r, g, b, LinearSRGBColorSpace);
  sun.intensity = SKIES[mat].sunStrength;
}

/** Calls `show` with what `select` reads from the game now and whenever it changes. */
function follow<T>(store: GameStore, select: () => T, show: (value: T) => void): () => void {
  let shown: T | undefined;
  const update = () => {
    const value = select();
    if (value !== shown) {
      shown = value;
      show(value);
    }
  };
  update();
  return store.subscribe(update);
}

function followMat(store: GameStore, show: (mat: Mat) => void): () => void {
  return follow(store, () => store.getState().table.mat, show);
}

// req: light.shadow-area
/**
 * Fits the sun's shadow box to the table and the tray in the store's own listener, so it follows
 * the table's size, undo and redo included, before the next frame. Returns the unsubscribe.
 */
function followTableSize(store: GameStore, sun: DirectionalLight, invalidate: () => void) {
  const size = () => {
    const { width, depth } = store.getState().table;
    return `${width}x${depth}`;
  };
  return follow(store, size, () => {
    const { width, depth } = store.getState().table;
    Object.assign(sun.shadow.camera, shadowArea({ width, depth }));
    sun.shadow.camera.updateProjectionMatrix();
    invalidate();
  });
}

// req: sky.mats, light.sky
/**
 * Shows the mat's sky, its sun colour and its soft light, and switches them in the store's own
 * listener, so they change with `table.mat` before the next frame. Returns the detach function.
 */
function followMatSky(target: SkyTarget): () => void {
  const { scene, renderer, sun, store, invalidate, keepBackground } = target;
  const maps = createSkyMaps(renderer);
  const unsubscribe = followMat(store, (mat) => {
    const { background, environment } = maps.of(mat);
    if (!keepBackground) {
      scene.background = background;
    }
    scene.environment = environment;
    showSun(sun, mat);
    invalidate();
  });
  return () => {
    unsubscribe();
    if (!keepBackground) {
      scene.background = null;
    }
    scene.environment = null;
    maps.dispose();
  };
}

/** The one view on the page owns it while advanced lighting is off. */
const PLAIN_BACKGROUND = new Color();

type PlainTarget = Omit<SkyTarget, "renderer" | "keepBackground"> & { ambient: AmbientLight };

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

// req: light.shadow-area
function sunShadow(mapSize: number | undefined) {
  return mapSize === undefined
    ? {}
    : {
        castShadow: true,
        "shadow-mapSize": [mapSize, mapSize] as const,
        "shadow-radius": SHADOW_SOFTNESS,
        "shadow-normalBias": SHADOW_NORMAL_BIAS,
      };
}

// req: sky.ground
/**
 * Catches the table's and the tray's shadows below the table top; never picked, never hides.
 * Without shadows it would show nothing, so it is left out.
 */
function Ground() {
  return (
    <mesh
      name={GROUND_NAME}
      position={[0, -GROUND_DEPTH, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={NO_RAYCAST}
      receiveShadow
    >
      <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
      <shadowMaterial opacity={GROUND_SHADOW_OPACITY} depthWrite={false} />
    </mesh>
  );
}

type SceneLightingProps = {
  store: GameStore;
  /** Bakes each mat's sky as backdrop and soft light; flat colours when off. */
  enableAdvancedLighting: boolean;
  /** The width of the sun's square shadow map in texels; no shadows and no ground when omitted. */
  shadowMapSize?: number;
  /** One piece with no table, as in a gallery thumbnail: no sky behind it and no ground below. */
  lonePiece?: boolean;
};

// req: light.sun, light.sky, sky.mats, light.shadow-area, sky.ground
/**
 * One sun fixed to the table, casting shadows over the table and the tray, the sky of the table's
 * mat as backdrop and soft light, and the ground below.
 */
export function SceneLighting({
  store,
  enableAdvancedLighting,
  shadowMapSize,
  lonePiece = false,
}: SceneLightingProps) {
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
      const keepBackground = lonePiece;
      return followMatSky({ scene, renderer, sun: light, store, invalidate, keepBackground });
    }
    return ambient.current === null
      ? undefined
      : followMatColours({ scene, sun: light, ambient: ambient.current, store, invalidate });
  }, [scene, renderer, store, invalidate, enableAdvancedLighting, lonePiece]);
  useLayoutEffect(
    () => (sun.current === null ? undefined : followTableSize(store, sun.current, invalidate)),
    [store, invalidate],
  );
  const { x, y, z } = sunDirection();
  return (
    <>
      <directionalLight
        ref={sun}
        name={SUN_NAME}
        position={[x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE]}
        {...sunShadow(shadowMapSize)}
      />
      {enableAdvancedLighting ? null : <ambientLight ref={ambient} />}
      {shadowMapSize === undefined || lonePiece ? null : <Ground />}
    </>
  );
}
