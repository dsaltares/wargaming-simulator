import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import type { Object3D, Scene, WebGLRenderer } from "three";
import { type FrameEdge, NO_EDGES } from "#/renderer/frame-loop.tsx";

/** What the casters were at the last shadow draw: in drawing order, objects and numbers. */
type CasterRecord = { refs: unknown[]; numbers: number[] };

type Comparison = { record: CasterRecord; ref: number; number: number; changed: boolean };

function compareRef(comparison: Comparison, value: unknown): void {
  const { refs } = comparison.record;
  if (refs[comparison.ref] !== value) {
    refs[comparison.ref] = value;
    comparison.changed = true;
  }
  comparison.ref += 1;
}

function compareNumbers(comparison: Comparison, values: ArrayLike<number>): void {
  const { numbers } = comparison.record;
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? 0;
    if (numbers[comparison.number] !== value) {
      numbers[comparison.number] = value;
      comparison.changed = true;
    }
    comparison.number += 1;
  }
}

type Caster = Object3D & {
  geometry?: unknown;
  shadow?: { camera: { projectionMatrix: { elements: ArrayLike<number> } } };
};

/** A light's shadow area is part of what it draws, so a new one redraws the shadows too. */
function compareCaster(comparison: Comparison, object: Caster): void {
  compareRef(comparison, object);
  compareRef(comparison, object.geometry);
  compareNumbers(comparison, object.matrixWorld.elements);
  if (object.shadow !== undefined) {
    compareNumbers(comparison, object.shadow.camera.projectionMatrix.elements);
  }
}

/** Walks what the shadow pass draws: a hidden object hides everything under it. */
function compareCasters(comparison: Comparison, object: Object3D): void {
  if (!object.visible) {
    return;
  }
  if (object.castShadow) {
    compareCaster(comparison, object);
  }
  for (const child of object.children) {
    compareCasters(comparison, child);
  }
}

/** Whether the scene's casters differ from the record, which is brought up to date. */
function castersChanged(scene: Scene, comparison: Comparison): boolean {
  comparison.ref = 0;
  comparison.number = 0;
  comparison.changed = false;
  compareCasters(comparison, scene);
  const { refs, numbers } = comparison.record;
  if (refs.length !== comparison.ref || numbers.length !== comparison.number) {
    refs.length = comparison.ref;
    numbers.length = comparison.number;
    comparison.changed = true;
  }
  return comparison.changed;
}

// req: light.shadow-follow
/**
 * Asks for a shadow draw when a caster was added, removed, moved, shown, hidden or given another
 * geometry since the last one, or a light's shadow area changed. It compares rather than being
 * told, so previews that move Three objects without any store are followed too. Runs last, so
 * every other edge has moved its objects.
 */
export function attachShadowUpdate(scene: Scene, renderer: WebGLRenderer): FrameEdge {
  const comparison: Comparison = {
    record: { refs: [], numbers: [] },
    ref: 0,
    number: 0,
    changed: false,
  };
  return {
    update() {
      // Three brings world matrices up to date only while rendering, after this edge.
      scene.updateMatrixWorld();
      if (castersChanged(scene, comparison)) {
        renderer.shadowMap.needsUpdate = true;
      }
    },
  };
}

// req: light.shadow-follow
/** The shadow update edge while the view draws shadows; none without them. */
export function useShadowUpdate(shadows: boolean): readonly FrameEdge[] {
  const scene = useThree((state) => state.scene);
  const renderer = useThree((state) => state.gl);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  useEffect(() => {
    if (!shadows) {
      return undefined;
    }
    setEdges([attachShadowUpdate(scene, renderer)]);
    renderer.shadowMap.needsUpdate = true;
    return () => setEdges(NO_EDGES);
  }, [scene, renderer, shadows]);
  return edges;
}
