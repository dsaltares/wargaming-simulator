import { Canvas, useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { useEffect, useState } from "react";
import { FIELD_OF_VIEW } from "../logic/camera.ts";
import { attachCameraInput } from "./camera-input-edge.ts";
import type { CameraStore } from "./camera-store.ts";
import { attachDragInput } from "./drag-input-edge.ts";
import { type FrameEdge, FrameLoop } from "./frame-loop.tsx";
import { useStandIds, useTable } from "./game-store-hooks.ts";
import { setScene } from "./scene-access.ts";
import { attachSceneBackground } from "./scene-background.ts";
import { StandMesh } from "./stand-mesh.tsx";
import { TableMesh } from "./table-mesh.tsx";
import { supportsWebgl2, WEBGL_MISSING_MESSAGE } from "./webgl.ts";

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

type SceneProps = { store: GameStore; camera: CameraStore };

// req: camera.initial, camera.edge-pan, drag.move
/**
 * Attaches the camera and drag input edges to the canvas; returns them for the frame loop. The
 * camera steps first, so the drag recasts the pointer against the pose drawn this frame.
 */
function useInputEdges(store: GameStore, cameraStore: CameraStore): readonly FrameEdge[] {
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
    const dragEdge = attachDragInput({ canvas, camera, scene, store, invalidate });
    setEdges([cameraEdge, dragEdge]);
    return () => {
      dragEdge.dispose();
      cameraEdge.dispose();
      setEdges(NO_EDGES);
    };
  }, [canvas, camera, scene, invalidate, store, cameraStore]);
  return edges;
}

// req: table.render
function GameScene({ store, camera }: SceneProps) {
  const table = useTable(store);
  const standIds = useStandIds(store);
  const edges = useInputEdges(store, camera);
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[600, 1500, 900]} intensity={1.5} />
      <TableMesh table={table} />
      {standIds.map((id) => (
        <StandMesh key={id} store={store} id={id} />
      ))}
      <SceneAccess />
      <SceneBackground />
      <FrameLoop edges={edges} />
    </>
  );
}

type TableViewProps = { store: GameStore; camera: CameraStore };

// req: table.render, table.webgl-missing
/** The 3D view of the game, or the WebGL 2 message where the browser can't draw it. */
export function TableView({ store, camera }: TableViewProps) {
  const [webgl] = useState(supportsWebgl2);
  if (!webgl) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <p role="alert">{WEBGL_MISSING_MESSAGE}</p>
      </div>
    );
  }
  // Frames are drawn on demand: R3F draws after every scene change, and an edge with work in
  // progress (held keys, a drag) calls `invalidate()` to keep frames coming. A still scene then
  // costs nothing, which matters under software WebGL and on battery.
  return (
    <Canvas
      camera={{ fov: FIELD_OF_VIEW, near: 1, far: 20000 }}
      frameloop="demand"
      events={noEvents}
    >
      <GameScene store={store} camera={camera} />
    </Canvas>
  );
}
