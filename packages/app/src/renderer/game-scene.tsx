import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { clampFocus } from "#/logic/camera.ts";
import type { AppliedStore } from "./applied-store.ts";
import type { CameraStore } from "./camera-store.ts";
import { createCoveredStore } from "./covered-store.ts";
import { DeploymentLayer } from "./deployment-layer.tsx";
import { useDiceEdges } from "./dice-edges.ts";
import { DiceTrayMesh } from "./dice-tray-mesh.tsx";
import { DiceMeshes } from "./die-mesh.tsx";
import { FrameLoop } from "./frame-loop.tsx";
import { useStandIds, useTable } from "./game-store-hooks.ts";
import { useInputEdges } from "./input-edges.ts";
import { useLabelEdges } from "./label-edges.ts";
import { useBounceEdge } from "./lighting/bounce-edge.ts";
import { SceneLighting } from "./lighting/scene-lighting.tsx";
import { useShadowUpdate } from "./lighting/shadow-update.ts";
import { LooseLayer } from "./loose-layer.tsx";
import { MeasureMesh } from "./measure-mesh.tsx";
import { MoveFeedbackMesh, WheelFeedbackMesh } from "./move-feedback-mesh.tsx";
import { PathDrawMesh } from "./path-draw-mesh.tsx";
import {
  ROTATE_HANDLE_NAME,
  RotateHandle,
  TERRAIN_ROTATE_HANDLE_NAME,
  WHEEL_HANDLE_NAMES,
} from "./rotate-handle.tsx";
import { setScene } from "./scene-access.ts";
import type { SceneProps } from "./scene-props.ts";
import { StandMesh } from "./stand-mesh.tsx";
import { TableMesh } from "./table-mesh.tsx";
import { TerrainLayer } from "./terrain/terrain-layer.tsx";
import { TokenLayer } from "./token-layer.tsx";
import { TerrainCardLayer } from "./triumph/terrain-card-layer.tsx";

/** Publishes the scene, camera and renderer through `getScene()` while they are mounted. */
export function SceneAccess() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const renderer = useThree((state) => state.gl);
  useEffect(() => {
    setScene({ scene, camera, renderer });
    return () => setScene(null);
  }, [scene, camera, renderer]);
  return null;
}

// req: setup.view, camera.pan-bounds
/** A resize, undone or redone included, keeps the focus within the new table's limits. */
function useFocusFollowsTable(store: AppliedStore, camera: CameraStore): void {
  const { width, depth } = useTable(store);
  useEffect(() => {
    camera.setParams(clampFocus(camera.getParams(), { width, depth }));
  }, [camera, width, depth]);
}

// req: table.render, rotate.handle, measure.ruler, unit.label, drag.ghost, dice.tray, card.overlay
// req: terrain.render, terrain-turn.handle, path-draw.points, token.discs, loose.cover-outline
// req: light.shadow-follow, light.bounce-update
export function GameScene(props: SceneProps) {
  const { store, selection, measure, terrain, drag, hover, tokens } = props;
  const covered = useMemo(() => createCoveredStore(store, drag), [store, drag]);
  useEffect(() => covered.follow(), [covered]);
  const table = useTable(store);
  const standIds = useStandIds(store);
  const inputEdges = useInputEdges(props);
  useFocusFollowsTable(props.store, props.camera);
  const labelEdges = useLabelEdges(props);
  const diceEdges = useDiceEdges(props);
  const shadowEdges = useShadowUpdate(props.shadowMapSize !== undefined);
  const bounceEdges = useBounceEdge({ store, drag, settings: props.bouncedLight });
  const edges = useMemo(
    () => [...inputEdges, ...diceEdges, ...labelEdges, ...shadowEdges, ...bounceEdges],
    [inputEdges, diceEdges, labelEdges, shadowEdges, bounceEdges],
  );
  return (
    <>
      <SceneLighting
        store={store}
        enableAdvancedLighting={props.enableAdvancedLighting ?? false}
        shadowMapSize={props.shadowMapSize}
      />
      <TableMesh table={table} />
      <TerrainLayer store={store} terrain={terrain} />
      <DeploymentLayer store={store} showDeployment={props.showDeployment} />
      <TerrainCardLayer store={store} cards={props.terrainCard} />
      <DiceTrayMesh table={table} />
      <DiceMeshes store={store} />
      <TokenLayer store={store} />
      <LooseLayer store={store} selection={selection} />
      {standIds.map((id) => (
        <StandMesh
          key={id}
          store={store}
          selection={selection}
          hover={hover}
          tokens={tokens}
          covered={covered}
          id={id}
        />
      ))}
      <RotateHandle name={ROTATE_HANDLE_NAME} />
      {WHEEL_HANDLE_NAMES.map((name) => (
        <RotateHandle key={name} name={name} />
      ))}
      <RotateHandle name={TERRAIN_ROTATE_HANDLE_NAME} />
      <MeasureMesh measure={measure} store={store} />
      <MoveFeedbackMesh drag={drag} store={store} />
      <WheelFeedbackMesh drag={drag} store={store} />
      <PathDrawMesh terrain={terrain} />
      <SceneAccess />
      <FrameLoop edges={edges} />
    </>
  );
}
