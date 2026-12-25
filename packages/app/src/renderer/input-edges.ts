import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useState } from "react";
import type { Camera, Scene } from "three";
import { type Inset, PANEL_WIDTH } from "#/logic/camera.ts";
import { isMac } from "#/logic/platform.ts";
import { attachCameraInput } from "./camera-input-edge.ts";
import type { CameraStore } from "./camera-store.ts";
import { type Grab, showGrab } from "./canvas-cursor.ts";
import { attachDragInput } from "./drag-input-edge.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { NO_EDGES } from "./frame-loop.tsx";
import { attachGameKeys } from "./game-keys-edge.ts";
import { attachMeasureInput } from "./measure-input-edge.ts";
import { attachMeasureKeys } from "./measure-keys-edge.ts";
import { createPicker } from "./picker.ts";
import { attachPointerPoint } from "./pointer-point.ts";
import type { SceneProps } from "./scene-props.ts";
import { attachStandKeys } from "./stand-keys-edge.ts";
import { attachTerrainInput } from "./terrain-input-edge.ts";
import { attachTerrainKeys } from "./terrain-keys-edge.ts";

type KeysOptions = Pick<SceneProps, "store" | "selection" | "measure" | "terrain" | "keys"> & {
  /** Whether a drag or turn is in progress. */
  busy: () => boolean;
  /** The view whose pointer Ctrl+V pastes at. */
  view: { canvas: HTMLCanvasElement; camera: Camera; scene: Scene };
};

// req: measure.exclusive, terrain-mode.exclusive
/** Whether the stand tools are live: neither measure nor terrain mode is on. */
function standToolsOn({ measure, terrain }: Pick<SceneProps, "measure" | "terrain">) {
  return () => measure.getState().tool === null && !terrain.getState().mode;
}

// req: measure.exclusive, history.keys, select.all-keys, terrain-mode.toggle, rotate.keys, clip.keys
/** The keyboard edges; returns the function that removes them. */
function attachKeys({ store, selection, measure, terrain, keys, busy, view }: KeysOptions) {
  // req: clip.place
  const pointer = attachPointerPoint(
    view.canvas,
    createPicker(view.canvas, view.camera, view.scene),
  );
  const enabled = standToolsOn({ measure, terrain });
  // Listening before the drag edge, it sees an Escape while the drag that Escape cancels is
  // still in progress, and leaves the selection alone.
  const removeStandKeys = attachStandKeys({ store, selection, busy, enabled });
  // After the stand keys, so an Escape that leaves measure mode doesn't also clear the selection.
  const removeMeasureKeys = attachMeasureKeys({ measure, busy });
  const removeTerrainKeys = attachTerrainKeys({ store, terrain, selection, measure, busy });
  const removeGameKeys = attachGameKeys({
    store,
    mac: isMac(keys.platform),
    busy,
    measureOn: () => measure.getState().tool !== null,
    actions: () => keys.actions.current,
    pointerAt: pointer.tableAt,
  });
  return () => {
    removeGameKeys();
    pointer.dispose();
    removeTerrainKeys();
    removeMeasureKeys();
    removeStandKeys();
  };
}

// req: camera.drag-pan-cursor
/** `grabbing` while a drag pan is on and `grab` while Space is held, over the edges' cursors. */
function attachGrabCursor(canvas: HTMLCanvasElement, camera: CameraStore): () => void {
  const grab = (): Grab => {
    if (camera.getState().panning) {
      return "grabbing";
    }
    return camera.getState().spaceHeld ? "grab" : null;
  };
  const show = () => showGrab(canvas, grab());
  show();
  const unsubscribe = camera.subscribe(show);
  return () => {
    unsubscribe();
    showGrab(canvas, null);
  };
}

/** Calls `listener` when measure or terrain mode changes; returns the unsubscribe function. */
function onModeChange(
  { measure, terrain }: Pick<SceneProps, "measure" | "terrain">,
  listener: () => void,
): () => void {
  const removers = [measure.subscribe(listener), terrain.subscribe(listener)];
  return () => {
    for (const remove of removers) {
      remove();
    }
  };
}

type PanelStores = Pick<SceneProps, "dice" | "tokens" | "armies">;

// req: dice.look
/** The pixels the open Dice, Tokens and Armies panels cover on the 3D view's right. */
function panelInset({ dice, tokens, armies }: PanelStores): Inset {
  const open = [dice, tokens, armies].filter((panel) => panel.getState().open).length;
  return { right: open * PANEL_WIDTH };
}

// req: dice.look
function usePanelInset({ dice, tokens, armies }: PanelStores): () => Inset {
  return useCallback(() => panelInset({ dice, tokens, armies }), [dice, tokens, armies]);
}

// req: camera.initial, camera.edge-pan, drag.move, select.click, measure.mode, measure.exclusive
// req: measure.ruler, history.keys, camera.drag-pan, camera.drag-pan-cursor
// The camera edge goes first, so the drag and the measure recast against this frame's pose.
export function useInputEdges({
  store,
  camera: cameraStore,
  selection,
  measure,
  terrain,
  drag,
  dice,
  tokens,
  armies,
  units,
  snap,
  hover,
  elements,
  keys,
}: SceneProps): readonly FrameEdge[] {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  const getInset = usePanelInset({ dice, tokens, armies });
  useEffect(() => {
    const getTable = () => store.getState().table;
    // req: camera.drag-pan
    const spaceHeld = () => cameraStore.getState().spaceHeld;
    const cameraInput = { canvas, camera, invalidate, store: cameraStore, getTable, getInset };
    const cameraEdge = attachCameraInput(cameraInput);
    // req: camera.edge-pan
    const view = { canvas, camera, scene, invalidate, spaceHeld, edgeDrag: cameraEdge.edgeDrag };
    let edgesBusy = () => false;
    const busy = () => edgesBusy();
    const removeKeys = attachKeys({ store, selection, measure, terrain, keys, busy, view });
    // req: measure.exclusive, terrain-mode.exclusive
    const enabled = standToolsOn({ measure, terrain });
    const dragEdge = attachDragInput({
      ...view,
      store,
      selection,
      hover,
      dragStore: drag,
      units,
      snap,
      enabled,
      selectionBox: () => elements.selectionBox.current,
    });
    // req: terrain-drag.move, terrain-drag.edge
    // After the keys, so they see a drag that Escape cancels as still in progress.
    const terrainEdge = attachTerrainInput({ ...view, store, terrain, hover, snap });
    edgesBusy = () => dragEdge.busy() || terrainEdge.busy();
    const unsubscribeModes = onModeChange({ measure, terrain }, dragEdge.refresh);
    const measureEdge = attachMeasureInput({ ...view, measure, getTable });
    const removeGrab = attachGrabCursor(canvas, cameraStore);
    setEdges([cameraEdge, dragEdge, terrainEdge, measureEdge]);
    return () => {
      removeGrab();
      measureEdge.dispose();
      terrainEdge.dispose();
      unsubscribeModes();
      dragEdge.dispose();
      removeKeys();
      cameraEdge.dispose();
      setEdges(NO_EDGES);
    };
  }, [
    canvas,
    camera,
    scene,
    invalidate,
    store,
    cameraStore,
    selection,
    measure,
    terrain,
    drag,
    getInset,
    units,
    snap,
    hover,
    elements,
    keys,
  ]);
  return edges;
}
