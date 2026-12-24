import type { Command, CommandType } from "@wargaming/core/commands/command.ts";
import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type LooseKind, LooseKindSchema } from "@wargaming/core/model/loose-tokens.ts";
import { type TokenKind, TokenKindSchema } from "@wargaming/core/model/tokens.ts";
import {
  Box3,
  LineLoop,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { CameraParams, Vec3 } from "#/logic/camera.ts";
import type { DiceControls } from "#/logic/dice-controls.ts";
import type { DiePose } from "#/logic/dice-tray.ts";
import { type Measurement, type RulerEnds, shownRuler, type Tool } from "#/logic/measure.ts";
import { type MoveFeedback, moveFeedback } from "#/logic/move-feedback.ts";
import type { Selection } from "#/logic/selection.ts";
import type { WheelFeedback } from "#/logic/wheel-feedback.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { ClipboardStore } from "#/renderer/clipboard-store.ts";
import { dieIndex } from "#/renderer/dice-poses.ts";
import type { DiceStore } from "#/renderer/dice-store.ts";
import { DICE_GROUP_NAME } from "#/renderer/die-mesh.tsx";
import type { DragStore } from "#/renderer/drag-store.ts";
import { LOOSE_PREFIX } from "#/renderer/loose-layer.tsx";
import { MEASURE_RING_NAME } from "#/renderer/measure-mesh.tsx";
import type { MeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { getDrawnSelectionBox, type SelectionBoxCorners } from "#/renderer/selection-box.tsx";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import { TOP_FACE } from "#/renderer/table-mesh.tsx";
import type { TerrainStore } from "#/renderer/terrain-store.ts";
import { quaternionFromThree, vec3FromThree } from "#/renderer/three-mapping.ts";
import { TOKEN_PREFIX } from "#/renderer/token-layer.tsx";
import type { AppStore } from "./app-store.ts";

/** Access for the production e2e test, installed in every build (design §4). */
export type TestBridge = {
  getState(): GameState;
  /** Test-only: replaces the game state without a command. */
  setGame(state: GameState): void;
  /** The camera's focus, distance, yaw and pitch. */
  getCamera(): CameraParams;
  /** Moves the camera; it changes only the view. */
  setCamera(params: CameraParams): void;
  /** The selected units or stands, with their IDs in the order they were selected. */
  getSelection(): Selection;
  /** What the highlight shows: a box's preview while one is dragged, else the selection. */
  getShownSelection(): Selection;
  /** How many commands the game store has applied since the page loaded. */
  commandCount(): number;
  /** The type of the last command the game store applied, or null before the first. */
  lastCommandType(): CommandType | null;
  /**
   * The measure tool, the shown measurement, whether a drag is in progress, the shown ruler's
   * resolved ends and the drawn `measure-ring`'s vertices on the table; null with measure mode off.
   */
  getMeasurement(): BridgeMeasurement | null;
  /** The game's commands, its current step and its saved step. */
  getHistory(): BridgeHistory;
  /** What the drag in progress shows: its ghosts, move line and contact line; null when none. */
  getMoveFeedback(): MoveFeedback | null;
  /** What the wheel in progress shows: its ghosts, arc and distance; null when none is. */
  getWheelFeedback(): WheelFeedback | null;
  /** The selection box shown: its pressed corner and the pointer, in CSS px from the canvas. */
  getSelectionBox(): SelectionBoxCorners | null;
  /** Each drawn `die:<i>`, in index order: its pose in core coordinates and its opacity. */
  getDicePoses(): BridgeDiePose[];
  /** The dice panel's counts and target, kept while the panel is closed. */
  getDiceControls(): DiceControls;
  /** The drawn `table` top face's texture: its name and repeat; null while it shows no texture. */
  getTableTop(): BridgeTableTop | null;
  /** Whether terrain mode is on. */
  getTerrainMode(): boolean;
  /** The selected terrain pieces' IDs, in the order they were selected. */
  getTerrainSelection(): EntityId[];
  /** The points of the path being drawn so far, or null while none is drawn. */
  getPathDraw(): Point[] | null;
  /** The ground height at a table point, in mm. */
  getGroundHeight(x: number, y: number): number;
  /** Each drawn token disc: its unit, its kind, its centre in table mm and the count it shows. */
  getTokenDiscs(): BridgeTokenDisc[];
  /**
   * Each drawn loose disc, in list order: its token, kind, centre and diameter in table mm, the
   * number it shows, its bottom centre's height and its up direction in core axes.
   */
  getLooseDiscs(): BridgeLooseDisc[];
  /** What the clipboard holds, or null when it is empty. */
  getClipboard(): TablePasteArgs | null;
};

export type BridgeLooseDisc = {
  id: EntityId;
  kind: LooseKind;
  x: number;
  y: number;
  diameter: number;
  shown: string;
  bottom: number;
  up: Vec3;
};

export type BridgeTokenDisc = {
  unitId: EntityId;
  kind: TokenKind;
  x: number;
  y: number;
  shown: string;
};

export type BridgeTableTop = { map: string; repeat: { x: number; y: number } };

export type BridgeDiePose = DiePose & { opacity: number };

export type BridgeHistory = { commands: Command[]; step: number; saved: number | null };

/** The stores the bridge reads. */
export type BridgeStores = {
  store: AppStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  terrain: TerrainStore;
  drag: DragStore;
  dice: DiceStore;
  clipboard: ClipboardStore;
};

export type BridgeMeasurement = {
  tool: Tool;
  shown: Measurement | null;
  dragging: boolean;
  ruler: RulerEnds | null;
  ring: PlanePoint[] | null;
};

declare global {
  interface Window {
    __wargaming?: TestBridge;
  }
}

/** Installs `window.__wargaming` for the stores; returns the function that removes it. */
export function installTestBridge({
  store,
  camera,
  selection,
  measure,
  terrain,
  drag,
  dice,
  clipboard,
}: BridgeStores): () => void {
  let count = 0;
  let lastType: CommandType | null = null;
  const unsubscribe = store.onApplied((command) => {
    count += 1;
    lastType = command.type;
  });
  const bridge: TestBridge = {
    getState: store.getState,
    setGame: store.replace,
    getCamera: camera.getParams,
    setCamera: camera.setParams,
    getSelection: selection.getSelection,
    // req: select.box-preview
    getShownSelection: selection.getShown,
    commandCount: () => count,
    lastCommandType: () => lastType,
    getMeasurement: () => bridgeMeasurement(measure, store),
    getHistory: () => bridgeHistory(store),
    // req: drag.ghost, drag.distance
    getMoveFeedback: () => moveFeedback(drag.getState().drag, store.getState()),
    // req: wheel.feedback
    getWheelFeedback: () => drag.getState().wheel,
    // req: select.box
    getSelectionBox: getDrawnSelectionBox,
    getDicePoses: drawnDicePoses,
    // req: dice.controls
    getDiceControls: () => dice.getState().controls,
    getTableTop: drawnTableTop,
    // req: terrain-mode.toggle, terrain-mode.switch
    getTerrainMode: () => terrain.getState().mode,
    getTerrainSelection: () => [...terrain.getState().selection],
    // req: path-draw.points
    getPathDraw: () => {
      const { drawing } = terrain.getState();
      return drawing === null ? null : [...drawing.points];
    },
    // req: ground.height
    getGroundHeight: (x, y) => groundHeight(store.getState().terrain, { x, y }),
    getTokenDiscs: drawnTokenDiscs,
    getLooseDiscs: () => drawnLooseDiscs(store.getState()),
    // req: clip.storage
    getClipboard: () => clipboard.getState().contents?.paste ?? null,
  };
  window.__wargaming = bridge;
  return () => {
    unsubscribe();
    if (window.__wargaming === bridge) {
      delete window.__wargaming;
    }
  };
}

// req: history.record
function bridgeHistory(store: AppStore): BridgeHistory {
  const { commands, step, saved } = store.getHistory();
  return { commands: [...commands], step, saved };
}

// req: measure.mode, measure.ruler, measure.range
function bridgeMeasurement(measure: MeasureStore, store: AppStore): BridgeMeasurement | null {
  const state = measure.getState();
  const { tool, shown, drag } = state;
  if (tool === null) {
    return null;
  }
  const ruler = shownRuler(state, store.getState());
  return { tool, shown, dragging: drag !== null, ruler, ring: drawnRing() };
}

// req: measure.range
/** The drawn ring's vertices back on the table plane, or null with no ring drawn. */
function drawnRing(): PlanePoint[] | null {
  const ring = getScene()?.getObjectByName(MEASURE_RING_NAME);
  if (!(ring instanceof LineLoop)) {
    return null;
  }
  ring.updateMatrixWorld();
  const position = ring.geometry.getAttribute("position");
  return Array.from({ length: position.count }, (_, i) => {
    const world = ring.localToWorld(new Vector3().fromBufferAttribute(position, i));
    return { x: world.x, y: -world.z };
  });
}

// req: dice.tray, dice.tray-failed
/** The drawn dice's poses, read back from the scene, and their materials' opacity. */
function drawnDicePoses(): BridgeDiePose[] {
  const dice = getScene()?.getObjectByName(DICE_GROUP_NAME)?.children ?? [];
  return [...dice]
    .sort((a, b) => dieIndex(a) - dieIndex(b))
    .map((die) => ({
      position: vec3FromThree(die.position),
      rotation: quaternionFromThree(die.quaternion),
      opacity: die instanceof Mesh ? opacityOf(die.material) : 1,
    }));
}

function opacityOf(material: Material | Material[]): number {
  return (Array.isArray(material) ? material[0] : material)?.opacity ?? 1;
}

// req: mat.render
function drawnTableTop(): BridgeTableTop | null {
  const table = getScene()?.getObjectByName("table");
  const top = table instanceof Mesh && Array.isArray(table.material) && table.material[TOP_FACE];
  if (!(top instanceof MeshStandardMaterial) || top.map === null) {
    return null;
  }
  return { map: top.map.name, repeat: { x: top.map.repeat.x, y: top.map.repeat.y } };
}

// req: token.discs
/** The drawn `token:<unit ID>:<kind>` discs, read back from the scene. */
function drawnTokenDiscs(): BridgeTokenDisc[] {
  const discs: Object3D[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith(TOKEN_PREFIX)) {
      discs.push(object);
    }
  });
  return discs.map((disc) => {
    const [unitId = "", kind] = disc.name.slice(TOKEN_PREFIX.length).split(":");
    const at = disc.getWorldPosition(new Vector3());
    return {
      unitId,
      kind: TokenKindSchema.parse(kind),
      x: at.x,
      y: -at.z,
      shown: String(disc.userData.shown),
    };
  });
}

// req: loose.render
/** The drawn `loose:<id>` discs, read back from the scene, in the game's list order. */
function drawnLooseDiscs(game: GameState): BridgeLooseDisc[] {
  const scene = getScene();
  return (game.looseTokens ?? []).flatMap(({ id }) => {
    const disc = scene?.getObjectByName(`${LOOSE_PREFIX}${id}`);
    return disc instanceof Mesh ? [looseDisc(id, disc)] : [];
  });
}

function looseDisc(id: EntityId, disc: Mesh): BridgeLooseDisc {
  disc.updateWorldMatrix(true, false);
  const at = disc.getWorldPosition(new Vector3());
  const turn = disc.getWorldQuaternion(new Quaternion());
  disc.geometry.computeBoundingBox();
  const size = (disc.geometry.boundingBox ?? new Box3()).getSize(new Vector3());
  const up = vec3FromThree(new Vector3(0, 1, 0).applyQuaternion(turn));
  return {
    id,
    kind: LooseKindSchema.parse(disc.userData.kind),
    x: at.x,
    y: -at.z,
    diameter: size.x,
    shown: String(disc.userData.shown),
    bottom: at.y,
    up,
  };
}
