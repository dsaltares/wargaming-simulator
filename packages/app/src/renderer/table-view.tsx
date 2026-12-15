import { Canvas, type RootState, useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { useEffect, useState } from "react";
import { FIELD_OF_VIEW, initialCamera, poseFromParams } from "../logic/camera.ts";
import { type FrameEdge, FrameLoop } from "./frame-loop.tsx";
import { useStandIds, useTable } from "./game-store-hooks.ts";
import { setScene } from "./scene-access.ts";
import { StandMesh } from "./stand-mesh.tsx";
import { TableMesh } from "./table-mesh.tsx";
import { applyPose } from "./three-mapping.ts";
import { supportsWebgl2, WEBGL_MISSING_MESSAGE } from "./webgl.ts";

const NO_EDGES: readonly FrameEdge[] = [];

/** R3F's own pointer events stay off: input comes from DOM events on the canvas (design §3). */
const noEvents = () => ({ enabled: false, priority: 0, compute: () => undefined });

/** Publishes the scene through `getScene()` while it is mounted. */
function SceneAccess() {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    setScene(scene);
    return () => setScene(null);
  }, [scene]);
  return null;
}

type SceneProps = { store: GameStore };

// req: table.render
function GameScene({ store }: SceneProps) {
  const table = useTable(store);
  const standIds = useStandIds(store);
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[600, 1500, 900]} intensity={1.5} />
      <TableMesh table={table} />
      {standIds.map((id) => (
        <StandMesh key={id} store={store} id={id} />
      ))}
      <SceneAccess />
      <FrameLoop edges={NO_EDGES} />
    </>
  );
}

type TableViewProps = { store: GameStore };

// req: table.render, table.webgl-missing
/** The 3D view of the game, or the WebGL 2 message where the browser can't draw it. */
export function TableView({ store }: TableViewProps) {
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
  // A fixed framing of the table until the camera input edge owns the camera.
  const placeCamera = ({ camera, size }: RootState) => {
    applyPose(camera, poseFromParams(initialCamera(store.getState().table, size)));
  };
  return (
    <Canvas
      camera={{ fov: FIELD_OF_VIEW, near: 1, far: 20000 }}
      frameloop="demand"
      events={noEvents}
      onCreated={placeCamera}
    >
      <GameScene store={store} />
    </Canvas>
  );
}
