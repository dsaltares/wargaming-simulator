import { Canvas, useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { type RefObject, useEffect, useRef, useState } from "react";
import { FIELD_OF_VIEW } from "../logic/camera.ts";
import { attachCameraInput } from "./camera-input-edge.ts";
import type { CameraStore } from "./camera-store.ts";
import { attachDragInput } from "./drag-input-edge.ts";
import { type FrameEdge, FrameLoop } from "./frame-loop.tsx";
import { useStandIds, useTable } from "./game-store-hooks.ts";
import { attachMeasureInput } from "./measure-input-edge.ts";
import { attachMeasureKeys } from "./measure-keys-edge.ts";
import { attachMeasureLabel, MeasureLabel } from "./measure-label.tsx";
import { MeasureMesh } from "./measure-mesh.tsx";
import type { MeasureStore } from "./measure-store.ts";
import { RotateHandle } from "./rotate-handle.tsx";
import { setScene } from "./scene-access.ts";
import { attachSceneBackground } from "./scene-background.ts";
import type { SelectionStore } from "./selection-store.ts";
import { attachStandKeys } from "./stand-keys-edge.ts";
import { StandMesh } from "./stand-mesh.tsx";
import { TableMesh } from "./table-mesh.tsx";
import type { UnitsStore } from "./units-store.ts";

const NO_EDGES: readonly FrameEdge[] = [];

/** R3F's own pointer events stay off: input comes from DOM events on the canvas (design §3). */
const noEvents = () => ({ enabled: false, priority: 0, compute: () => undefined });

/** Publishes the scene and camera through `getScene()` while they are mounted. */
function SceneAccess() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    setScene({ scene, camera });
    return () => setScene(null);
  }, [scene, camera]);
  return null;
}

// req: theme.scene
/** Keeps the scene background in the theme's background colour. */
function SceneBackground() {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => attachSceneBackground(scene, invalidate), [scene, invalidate]);
  return null;
}

type SceneProps = {
  store: GameStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  labelRef: RefObject<HTMLDivElement | null>;
};

type TableViewProps = Omit<SceneProps, "labelRef"> & { units: UnitsStore };

// req: camera.initial, camera.edge-pan, drag.move, select.click, measure.mode, measure.exclusive
// req: measure.ruler
// The camera edge goes first, so the drag, the measure and the label recast against this frame's
// pose.
function useInputEdges({
  store,
  camera: cameraStore,
  selection,
  measure,
  labelRef,
}: SceneProps): readonly FrameEdge[] {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  useEffect(() => {
    const getTable = () => store.getState().table;
    const cameraEdge = attachCameraInput({
      canvas,
      camera,
      store: cameraStore,
      getTable,
      invalidate,
    });
    let dragBusy = () => false;
    // req: measure.exclusive
    const enabled = () => measure.getMeasure().tool === null;
    // Listening before the drag edge, it sees an Escape while the drag that Escape cancels is
    // still in progress, and leaves the selection alone.
    const removeStandKeys = attachStandKeys({
      store,
      selection,
      busy: () => dragBusy(),
      enabled,
    });
    // After the stand keys, so an Escape that leaves measure mode doesn't also clear the selection.
    const removeMeasureKeys = attachMeasureKeys({ measure, busy: () => dragBusy() });
    const dragEdge = attachDragInput({
      canvas,
      camera,
      scene,
      store,
      selection,
      invalidate,
      enabled,
    });
    dragBusy = dragEdge.busy;
    const unsubscribeMeasure = measure.subscribe(dragEdge.refresh);
    const measureEdge = attachMeasureInput({
      canvas,
      camera,
      scene,
      measure,
      getTable,
      invalidate,
    });
    const labelEdge = attachMeasureLabel({
      canvas,
      camera,
      measure,
      store,
      label: () => labelRef.current,
    });
    setEdges([cameraEdge, dragEdge, measureEdge, labelEdge]);
    return () => {
      measureEdge.dispose();
      unsubscribeMeasure();
      dragEdge.dispose();
      removeMeasureKeys();
      removeStandKeys();
      cameraEdge.dispose();
      setEdges(NO_EDGES);
    };
  }, [canvas, camera, scene, invalidate, store, cameraStore, selection, measure, labelRef]);
  return edges;
}

// req: table.render, rotate.handle, measure.ruler
function GameScene(props: SceneProps) {
  const { store, selection, measure } = props;
  const table = useTable(store);
  const standIds = useStandIds(store);
  const edges = useInputEdges(props);
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[600, 1500, 900]} intensity={1.5} />
      <TableMesh table={table} />
      {standIds.map((id) => (
        <StandMesh key={id} store={store} selection={selection} id={id} />
      ))}
      <RotateHandle />
      <MeasureMesh measure={measure} store={store} />
      <SceneAccess />
      <SceneBackground />
      <FrameLoop edges={edges} />
    </>
  );
}

// req: table.render, measure.ruler
/** The 3D view of the game. Needs WebGL 2: the app checks for it before mounting this. */
export function TableView({ units, ...props }: TableViewProps) {
  const labelRef = useRef<HTMLDivElement>(null);
  // Frames are drawn on demand: R3F draws after every scene change, and an edge with work in
  // progress (held keys, a drag) calls `invalidate()` to keep frames coming. A still scene then
  // costs nothing, which matters under software WebGL and on battery.
  return (
    <>
      <Canvas
        camera={{ fov: FIELD_OF_VIEW, near: 1, far: 20000 }}
        frameloop="demand"
        events={noEvents}
      >
        <GameScene {...props} labelRef={labelRef} />
      </Canvas>
      <MeasureLabel measure={props.measure} store={props.store} units={units} labelRef={labelRef} />
    </>
  );
}
