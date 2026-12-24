import { Canvas, useThree } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Camera, Scene } from "three";
import { clampFocus, FIELD_OF_VIEW, type Inset, PANEL_WIDTH } from "#/logic/camera.ts";
import { isMac } from "#/logic/platform.ts";
import type { AppliedStore } from "./applied-store.ts";
import { attachCameraInput } from "./camera-input-edge.ts";
import type { CameraStore } from "./camera-store.ts";
import { type Grab, showGrab } from "./canvas-cursor.ts";
import { createCoveredStore } from "./covered-store.ts";
import { DeploymentLayer } from "./deployment-layer.tsx";
import { attachDiceAnimation, browserPrefersReducedMotion } from "./dice-animation-edge.ts";
import { attachDicePoses } from "./dice-poses.ts";
import type { DiceStore } from "./dice-store.ts";
import { DiceTrayMesh } from "./dice-tray-mesh.tsx";
import { DiceMeshes } from "./die-mesh.tsx";
import { attachDragInput } from "./drag-input-edge.ts";
import type { DragStore } from "./drag-store.ts";
import { DrawHint } from "./draw-hint.tsx";
import { type FrameEdge, FrameLoop } from "./frame-loop.tsx";
import { attachGameKeys, browserPlatform, type ShellShortcuts } from "./game-keys-edge.ts";
import { useStandIds, useTable } from "./game-store-hooks.ts";
import { createHoverStore, type HoverStore } from "./hover-store.ts";
import { attachLooseLabel, LooseLabel } from "./loose-label.tsx";
import { LooseLayer } from "./loose-layer.tsx";
import { attachMeasureInput } from "./measure-input-edge.ts";
import { attachMeasureKeys } from "./measure-keys-edge.ts";
import { attachMeasureLabel, MeasureLabel } from "./measure-label.tsx";
import { MeasureMesh } from "./measure-mesh.tsx";
import type { MeasureStore } from "./measure-store.ts";
import { MoveFeedbackMesh, WheelFeedbackMesh } from "./move-feedback-mesh.tsx";
import { attachMoveLabel, attachWheelLabel, MoveLabel, WheelLabel } from "./move-label.tsx";
import { PathDrawMesh } from "./path-draw-mesh.tsx";
import { createPicker } from "./picker.ts";
import { attachPointerPoint } from "./pointer-point.ts";
import {
  ROTATE_HANDLE_NAME,
  RotateHandle,
  TERRAIN_ROTATE_HANDLE_NAME,
  WHEEL_HANDLE_NAMES,
} from "./rotate-handle.tsx";
import { setScene } from "./scene-access.ts";
import { attachSceneBackground } from "./scene-background.ts";
import { SelectionBox } from "./selection-box.tsx";
import type { SelectionStore } from "./selection-store.ts";
import type { ShowDeploymentStore } from "./show-deployment-store.ts";
import type { SnapStore } from "./snap-store.ts";
import { attachStandKeys } from "./stand-keys-edge.ts";
import { StandMesh } from "./stand-mesh.tsx";
import { TableMesh } from "./table-mesh.tsx";
import { TerrainLayer } from "./terrain/terrain-layer.tsx";
import { attachTerrainInput } from "./terrain-input-edge.ts";
import { attachTerrainKeys } from "./terrain-keys-edge.ts";
import { attachTerrainLabel, TerrainLabel } from "./terrain-label.tsx";
import type { TerrainStore } from "./terrain-store.ts";
import { TokenLayer } from "./token-layer.tsx";
import type { TokensStore } from "./tokens-store.ts";
import type { ArmiesStore } from "./triumph/armies-store.ts";
import { TerrainCardLayer } from "./triumph/terrain-card-layer.tsx";
import type { TerrainCardStore } from "./triumph/terrain-card-store.ts";
import { attachUnitLabel, UnitLabel } from "./unit-label.tsx";
import type { UnitsStore } from "./units-store.ts";

const NO_EDGES: readonly FrameEdge[] = [];

/** R3F's own pointer events stay off: input comes from DOM events on the canvas (design §3). */
const noEvents = () => ({ enabled: false, priority: 0, compute: () => undefined });

/** Publishes the scene, camera and renderer through `getScene()` while they are mounted. */
function SceneAccess() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const renderer = useThree((state) => state.gl);
  useEffect(() => {
    setScene({ scene, camera, renderer });
    return () => setScene(null);
  }, [scene, camera, renderer]);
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
  store: AppliedStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  terrain: TerrainStore;
  drag: DragStore;
  dice: DiceStore;
  tokens: TokensStore;
  armies: ArmiesStore;
  units: UnitsStore;
  snap: SnapStore;
  showDeployment: ShowDeploymentStore;
  terrainCard: TerrainCardStore;
  hover: HoverStore;
  labelRef: RefObject<HTMLDivElement | null>;
  unitLabelRef: RefObject<HTMLDivElement | null>;
  looseLabelRef: RefObject<HTMLDivElement | null>;
  terrainLabelRef: RefObject<HTMLDivElement | null>;
  moveLabelRef: RefObject<HTMLDivElement | null>;
  wheelLabelRef: RefObject<HTMLDivElement | null>;
  selectionBoxRef: RefObject<HTMLDivElement | null>;
  keys: GameKeysContext;
  /** Whether the player prefers reduced motion: dice then land at once. */
  prefersReducedMotion: () => boolean;
};

type GameKeysContext = {
  /** The platform name, as the browser reports it: it picks Ctrl or Cmd for the game keys. */
  platform: string;
  /** The shell's current save, load, select-all and clipboard actions. */
  actions: RefObject<ShellShortcuts>;
};

type TableViewProps = Omit<
  SceneProps,
  | "hover"
  | "labelRef"
  | "unitLabelRef"
  | "looseLabelRef"
  | "terrainLabelRef"
  | "moveLabelRef"
  | "wheelLabelRef"
  | "selectionBoxRef"
  | "keys"
  | "prefersReducedMotion"
> &
  ShellShortcuts & {
    /** Whether the player prefers reduced motion; the browser's setting when omitted. Tests pass one. */
    prefersReducedMotion?: () => boolean;
    /** The platform name; the browser's own when omitted. Tests pass one. */
    platform?: string;
  };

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

// req: dice.look
/** The pixels the open Dice, Tokens and Armies panels cover on the 3D view's right. */
function panelInset(dice: DiceStore, tokens: TokensStore, armies: ArmiesStore): Inset {
  const open = [dice, tokens, armies].filter((panel) => panel.getState().open).length;
  return { right: open * PANEL_WIDTH };
}

// req: dice.look
function usePanelInset(dice: DiceStore, tokens: TokensStore, armies: ArmiesStore): () => Inset {
  return useCallback(() => panelInset(dice, tokens, armies), [dice, tokens, armies]);
}

// req: setup.view, camera.pan-bounds
/** A resize, undone or redone included, keeps the focus within the new table's limits. */
function useFocusFollowsTable(store: AppliedStore, camera: CameraStore): void {
  const { width, depth } = useTable(store);
  useEffect(() => {
    camera.setParams(clampFocus(camera.getParams(), { width, depth }));
  }, [camera, width, depth]);
}

// req: camera.initial, camera.edge-pan, drag.move, select.click, measure.mode, measure.exclusive
// req: measure.ruler, history.keys, camera.drag-pan, camera.drag-pan-cursor
// The camera edge goes first, so the drag and the measure recast against this frame's pose.
function useInputEdges({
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
  selectionBoxRef,
  keys,
}: SceneProps): readonly FrameEdge[] {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  const getInset = usePanelInset(dice, tokens, armies);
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
      selectionBox: () => selectionBoxRef.current,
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
    selectionBoxRef,
    keys,
  ]);
  return edges;
}

// req: measure.ruler, unit.label, drag.distance, terrain-mode.exclusive, terrain-label.hover
// req: wheel.feedback, loose.label
/** The DOM labels over the canvas: they run after the input edges, at this frame's pose. */
function useLabelEdges({
  store,
  measure,
  terrain,
  drag,
  hover,
  labelRef,
  unitLabelRef,
  looseLabelRef,
  terrainLabelRef,
  moveLabelRef,
  wheelLabelRef,
}: SceneProps): readonly FrameEdge[] {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  return useMemo(
    () => [
      attachMeasureLabel({ canvas, camera, measure, store, label: () => labelRef.current }),
      attachUnitLabel({
        canvas,
        camera,
        hover,
        store,
        hidden: () => terrain.getState().mode,
        label: () => unitLabelRef.current,
      }),
      attachLooseLabel({
        canvas,
        camera,
        hover,
        store,
        hidden: () => terrain.getState().mode,
        label: () => looseLabelRef.current,
      }),
      attachTerrainLabel({
        canvas,
        camera,
        hover,
        store,
        terrain,
        label: () => terrainLabelRef.current,
      }),
      attachMoveLabel({ canvas, camera, drag, store, label: () => moveLabelRef.current }),
      attachWheelLabel({ canvas, camera, drag, label: () => wheelLabelRef.current }),
    ],
    [
      canvas,
      camera,
      store,
      measure,
      terrain,
      drag,
      hover,
      labelRef,
      unitLabelRef,
      looseLabelRef,
      terrainLabelRef,
      moveLabelRef,
      wheelLabelRef,
    ],
  );
}

// req: dice.tray, dice.tumble
/**
 * Poses the dice each frame, tumbling or at rest, and asks for a frame whenever the game
 * changes under them. The poses are drawn before the tumble's clocks advance.
 */
function useDiceEdges({ store, prefersReducedMotion }: SceneProps): readonly FrameEdge[] {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  useEffect(() => store.subscribe(() => invalidate()), [store, invalidate]);
  useEffect(() => {
    const animation = attachDiceAnimation({ store, invalidate, prefersReducedMotion });
    setEdges([attachDicePoses(scene, animation.pose), animation]);
    return () => {
      animation.dispose();
      setEdges(NO_EDGES);
    };
  }, [scene, store, invalidate, prefersReducedMotion]);
  return edges;
}

// req: table.render, rotate.handle, measure.ruler, unit.label, drag.ghost, dice.tray, card.overlay
// req: terrain.render, terrain-turn.handle, path-draw.points, token.discs, loose.cover-outline
function GameScene(props: SceneProps) {
  const { store, selection, measure, terrain, drag, hover, tokens } = props;
  const covered = useMemo(() => createCoveredStore(store, drag), [store, drag]);
  useEffect(() => covered.follow(), [covered]);
  const table = useTable(store);
  const standIds = useStandIds(store);
  const inputEdges = useInputEdges(props);
  useFocusFollowsTable(props.store, props.camera);
  const labelEdges = useLabelEdges(props);
  const diceEdges = useDiceEdges(props);
  const edges = useMemo(
    () => [...inputEdges, ...diceEdges, ...labelEdges],
    [inputEdges, diceEdges, labelEdges],
  );
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[600, 1500, 900]} intensity={1.5} />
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
      <SceneBackground />
      <FrameLoop edges={edges} />
    </>
  );
}

// req: table.render, measure.ruler, unit.label, drag.distance, path-draw.points
/** The 3D view of the game. Needs WebGL 2: the app checks for it before mounting this. */
export function TableView({
  platform,
  onSave,
  onLoad,
  onSelectAll,
  onCut,
  onCopy,
  onPaste,
  prefersReducedMotion,
  ...props
}: TableViewProps) {
  const labelRef = useRef<HTMLDivElement>(null);
  const actions = useRef<ShellShortcuts>({});
  actions.current = { onSave, onLoad, onSelectAll, onCut, onCopy, onPaste };
  const [keys] = useState(() => ({ platform: platform ?? browserPlatform(), actions }));
  const unitLabelRef = useRef<HTMLDivElement>(null);
  const looseLabelRef = useRef<HTMLDivElement>(null);
  const terrainLabelRef = useRef<HTMLDivElement>(null);
  const moveLabelRef = useRef<HTMLDivElement>(null);
  const wheelLabelRef = useRef<HTMLDivElement>(null);
  const selectionBoxRef = useRef<HTMLDivElement>(null);
  const [hover] = useState(createHoverStore);
  const [reducedMotion] = useState(() => prefersReducedMotion ?? browserPrefersReducedMotion);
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
        <GameScene
          {...props}
          keys={keys}
          prefersReducedMotion={reducedMotion}
          hover={hover}
          labelRef={labelRef}
          unitLabelRef={unitLabelRef}
          looseLabelRef={looseLabelRef}
          terrainLabelRef={terrainLabelRef}
          moveLabelRef={moveLabelRef}
          wheelLabelRef={wheelLabelRef}
          selectionBoxRef={selectionBoxRef}
        />
      </Canvas>
      <SelectionBox boxRef={selectionBoxRef} />
      <UnitLabel labelRef={unitLabelRef} />
      <LooseLabel labelRef={looseLabelRef} />
      <TerrainLabel labelRef={terrainLabelRef} />
      <DrawHint terrain={props.terrain} />
      <MeasureLabel
        measure={props.measure}
        store={props.store}
        units={props.units}
        labelRef={labelRef}
      />
      <MoveLabel
        drag={props.drag}
        store={props.store}
        units={props.units}
        labelRef={moveLabelRef}
      />
      <WheelLabel drag={props.drag} units={props.units} labelRef={wheelLabelRef} />
    </>
  );
}
