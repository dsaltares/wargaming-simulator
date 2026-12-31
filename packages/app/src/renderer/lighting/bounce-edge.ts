import { useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Size } from "@wargaming/core/model/geometry.ts";
import { useEffect, useState } from "react";
import {
  Box3,
  type Camera,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import {
  type BounceSchedule,
  bounceChanged,
  type ProbeRange,
  updateBounce,
} from "#/logic/bounce-schedule.ts";
import { type ProbeGrid, probeCount, probeGrid } from "#/logic/probe-grid.ts";
import { DICE_TRAY_NAME } from "#/renderer/dice-tray-mesh.tsx";
import type { DragStore } from "#/renderer/drag-store.ts";
import { type FrameEdge, NO_EDGES } from "#/renderer/frame-loop.tsx";
import { useMatTextures } from "#/renderer/mat-texture-context.tsx";
import { useTerrainModels } from "#/renderer/terrain/model-cache-context.tsx";
import { TERRAIN_PREFIX } from "#/renderer/terrain/terrain-layer.tsx";
import { type BouncedLight, createBouncedLight } from "./bounced-light.ts";
import { GROUND_NAME, SUN_NAME } from "./scene-lighting.tsx";

/** How the probe grid is sized for a table and its tallest piece. Tests pass a tiny one. */
export type BouncedLightSettings = { grid: (table: Size, tallest: number) => ProbeGrid };

export const BOUNCED_LIGHT: BouncedLightSettings = { grid: probeGrid };

type Subscribe = (listener: () => void) => () => void;

export type BounceEdgeOptions = {
  scene: Scene;
  renderer: WebGLRenderer;
  camera: Camera;
  store: GameStore;
  drag: DragStore;
  /** Terrain models and mat textures that load: each one is a change. */
  loads: readonly Subscribe[];
  invalidate: () => void;
  settings: BouncedLightSettings;
};

export type BounceEdge = FrameEdge & { dispose(): void };

type BounceState = {
  schedule: BounceSchedule;
  grid: ProbeGrid | null;
  /** The grid being worked out, never shown until it is finished. */
  pending: BouncedLight | null;
  /** The finished grid lighting the scene; `scene.environment` is null meanwhile. */
  inUse: BouncedLight | null;
  /** The sky's light, put back in `scene.environment` when the grid in use is dropped. */
  skyLight: Texture | null;
  /** Counts the grids handed to the shader compiler: a later count cancels the swap. */
  compiling: number;
  /** A change since the last frame: that frame's time started before it, so it doesn't count. */
  changedSinceFrame: boolean;
};

/** What reflects light: the rest only receives it, and is hidden while probes render. */
const REFLECTING = new Set(["table", DICE_TRAY_NAME, GROUND_NAME, SUN_NAME]);

function reflects(object: Object3D): boolean {
  return REFLECTING.has(object.name) || object.name.startsWith(TERRAIN_PREFIX);
}

const pieceBounds = new Box3();

/** The height of the tallest terrain piece in mm, model included. */
function tallestPiece(scene: Scene): number {
  let tallest = 0;
  for (const child of scene.children) {
    if (child.name.startsWith(TERRAIN_PREFIX)) {
      tallest = Math.max(tallest, pieceBounds.setFromObject(child).max.y);
    }
  }
  return tallest;
}

const CAMERA_POSE_LENGTH = 7;

/** Tells whether the camera moved since the last call. */
function cameraTracker(camera: Camera) {
  const last = new Float64Array(CAMERA_POSE_LENGTH);
  const now = new Float64Array(CAMERA_POSE_LENGTH);
  return () => {
    const { position, quaternion } = camera;
    now.set([position.x, position.y, position.z]);
    now.set([quaternion.x, quaternion.y, quaternion.z, quaternion.w], 3);
    const moved = now.some((value, index) => last[index] !== value);
    last.set(now);
    return moved;
  };
}

type Signature = { terrain: unknown; mat: string; size: string };

function signature(store: GameStore): Signature {
  const { terrain, table } = store.getState();
  return { terrain, mat: table.mat, size: `${table.width}x${table.depth}` };
}

type Bounce = { options: BounceEdgeOptions; state: BounceState; cameraMoved: () => boolean };

function dropPending({ state }: Bounce): void {
  state.pending?.dispose();
  state.pending = null;
  state.compiling += 1;
}

function dropInUse({ options: { scene }, state }: Bounce): void {
  const { inUse } = state;
  if (inUse === null) {
    return;
  }
  scene.remove(inUse.light);
  inUse.dispose();
  state.inUse = null;
  if (scene.environment === null) {
    scene.environment = state.skyLight;
  }
}

// req: light.bounce-update
/** Drops any unfinished grid, and on a mat change the one in use too, and waits again. */
function changed(bounce: Bounce, { mat }: { mat: boolean }): void {
  dropPending(bounce);
  if (mat) {
    dropInUse(bounce);
  }
  bounce.state.schedule = bounceChanged(0);
  bounce.state.changedSinceFrame = true;
  bounce.options.invalidate();
}

function busy({ options: { renderer, drag }, cameraMoved }: Bounce): boolean {
  const { drag: dragging, wheel } = drag.getState();
  const moved = cameraMoved();
  // The shadow update asks for a draw when something that casts a shadow moved: a turn, a tumble.
  const { shadowMap } = renderer;
  const casterMoved = shadowMap.enabled && shadowMap.needsUpdate;
  return moved || casterMoved || dragging.kind !== "idle" || wheel !== null;
}

function sizeGrid({ options: { store, scene, settings }, state }: Bounce): void {
  const { width, depth } = store.getState().table;
  state.grid = settings.grid({ width, depth }, tallestPiece(scene));
  state.schedule = { ...state.schedule, total: probeCount(state.grid) };
}

/** Everything that doesn't reflect light, and the grid in use, whose light the sky already has. */
function leftOut({ options: { scene }, state }: Bounce): Object3D[] {
  const hidden = scene.children.filter((child) => !reflects(child));
  return state.inUse === null ? hidden : [...hidden, state.inUse.light];
}

// req: light.bounce
function workOut(bounce: Bounce, range: ProbeRange): void {
  const { options, state } = bounce;
  const { scene, renderer } = options;
  const skyLight = state.inUse === null ? scene.environment : state.skyLight;
  if (state.grid === null || skyLight === null) {
    return;
  }
  state.pending ??= createBouncedLight(state.grid);
  state.pending.workOut({ renderer, scene, skyLight, leftOut: leftOut(bounce) }, range);
  // The probes drew the shadows without the stands: draw them again before this frame shows.
  renderer.shadowMap.needsUpdate = true;
}

// req: light.bounce-update
function swap(bounce: Bounce, finished: BouncedLight): void {
  const { options, state } = bounce;
  dropInUse(bounce);
  state.skyLight = options.scene.environment;
  options.scene.add(finished.light);
  options.scene.environment = null;
  state.inUse = finished;
  state.pending = null;
  options.invalidate();
}

/** Compiles the materials as they are with `finished` lighting the scene instead of the sky. */
function compileWith({ options, state }: Bounce, finished: BouncedLight): Promise<unknown> {
  const { scene, renderer, camera } = options;
  const { environment } = scene;
  const shown = state.inUse?.light;
  if (shown !== undefined) {
    shown.visible = false;
  }
  scene.add(finished.light);
  scene.environment = null;
  const compiled = renderer.compileAsync(scene, camera);
  scene.remove(finished.light);
  scene.environment = environment;
  if (shown !== undefined) {
    shown.visible = true;
  }
  return compiled;
}

/** Swaps the finished grid in once its shaders are compiled, unless a change dropped it. */
function compileThenSwap(bounce: Bounce): void {
  const { state } = bounce;
  const finished = state.pending;
  if (finished === null) {
    return;
  }
  state.compiling += 1;
  const ticket = state.compiling;
  void compileWith(bounce, finished).then(() => {
    if (state.compiling === ticket && state.pending === finished) {
      swap(bounce, finished);
    }
  });
}

function update(bounce: Bounce, dt: number): void {
  const { state } = bounce;
  if (state.schedule.phase === "waiting") {
    sizeGrid(bounce);
  }
  const ms = state.changedSinceFrame ? 0 : dt * 1000;
  state.changedSinceFrame = false;
  const step = updateBounce(state.schedule, { dt: ms, busy: busy(bounce) });
  state.schedule = step.schedule;
  if (step.work !== null) {
    workOut(bounce, step.work);
  }
  if (step.finished) {
    compileThenSwap(bounce);
  }
  if (step.needsFrame) {
    bounce.options.invalidate();
  }
}

/** Calls `changed` when the terrain, the mat or the table's size changes, or something loads. */
function followChanges(bounce: Bounce): () => void {
  const { store, loads } = bounce.options;
  let shown = signature(store);
  const unsubscribes = [
    store.subscribe(() => {
      const now = signature(store);
      if (now.terrain !== shown.terrain || now.mat !== shown.mat || now.size !== shown.size) {
        changed(bounce, { mat: now.mat !== shown.mat });
      }
      shown = now;
    }),
    ...loads.map((subscribe) => subscribe(() => changed(bounce, { mat: false }))),
  ];
  return () => {
    for (const unsubscribe of unsubscribes) {
      unsubscribe();
    }
  };
}

// req: light.bounce, light.bounce-update
/**
 * Works bounced light out over frames after the terrain, the mat, the table's size, a terrain
 * model or a mat texture changes, pausing while the player drags, turns, rolls or moves the
 * camera, and swaps in each finished grid as a whole. Asks for frames only while work is left.
 * Runs after the shadow update, whose request for a shadow draw means something moved.
 */
export function attachBounceEdge(options: BounceEdgeOptions): BounceEdge {
  const state: BounceState = {
    schedule: bounceChanged(0),
    grid: null,
    pending: null,
    inUse: null,
    skyLight: null,
    compiling: 0,
    changedSinceFrame: true,
  };
  const bounce: Bounce = { options, state, cameraMoved: cameraTracker(options.camera) };
  const unfollow = followChanges(bounce);
  options.invalidate();
  return {
    update: (dt) => update(bounce, dt),
    dispose() {
      unfollow();
      dropPending(bounce);
      dropInUse(bounce);
    },
  };
}

type BounceEdgeProps = {
  store: GameStore;
  drag: DragStore;
  /** No bounced light when omitted. */
  settings: BouncedLightSettings | undefined;
};

// req: light.bounce, light.bounce-update
/** The bounced light edge while the view has bounced light; none without it. */
export function useBounceEdge({ store, drag, settings }: BounceEdgeProps): readonly FrameEdge[] {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const terrainModels = useTerrainModels();
  const matTextures = useMatTextures();
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  useEffect(() => {
    if (settings === undefined) {
      return undefined;
    }
    const loads = [terrainModels, matTextures].flatMap((cache) =>
      cache === null ? [] : [cache.subscribe],
    );
    const edge = attachBounceEdge({
      scene,
      renderer,
      camera,
      store,
      drag,
      loads,
      invalidate,
      settings,
    });
    setEdges([edge]);
    return () => {
      setEdges(NO_EDGES);
      edge.dispose();
    };
  }, [scene, renderer, camera, store, drag, invalidate, settings, terrainModels, matTextures]);
  return edges;
}
