import type { Command, CommandType } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { LineLoop, Vector3 } from "three";
import type { CameraParams } from "#/logic/camera.ts";
import { type Measurement, type RulerEnds, shownRuler, type Tool } from "#/logic/measure.ts";
import { type MoveFeedback, moveFeedback } from "#/logic/move-feedback.ts";
import type { Selection } from "#/logic/selection.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { DragStore } from "#/renderer/drag-store.ts";
import { MEASURE_RING_NAME } from "#/renderer/measure-mesh.tsx";
import type { MeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { getDrawnSelectionBox, type SelectionBoxCorners } from "#/renderer/selection-box.tsx";
import type { SelectionStore } from "#/renderer/selection-store.ts";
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
  /** What the drag in progress shows: its ghosts and move line; null when it shows none. */
  getMoveFeedback(): MoveFeedback | null;
  /** The selection box shown: its pressed corner and the pointer, in CSS px from the canvas. */
  getSelectionBox(): SelectionBoxCorners | null;
};

export type BridgeHistory = { commands: Command[]; step: number; saved: number | null };

/** The stores the bridge reads. */
export type BridgeStores = {
  store: AppStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  drag: DragStore;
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
  drag,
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
    getMoveFeedback: () => moveFeedback(drag.getDrag(), store.getState()),
    // req: select.box
    getSelectionBox: getDrawnSelectionBox,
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
  const state = measure.getMeasure();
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
