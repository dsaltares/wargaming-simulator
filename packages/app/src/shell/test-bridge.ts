import type { CommandType } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { CameraParams } from "../logic/camera.ts";
import type { Selection } from "../logic/selection.ts";
import type { CameraStore } from "../renderer/camera-store.ts";
import type { SelectionStore } from "../renderer/selection-store.ts";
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
  /** The selected stands' IDs, in the order they were selected. */
  getSelection(): Selection;
  /** How many commands the game store has applied since the page loaded. */
  commandCount(): number;
  /** The type of the last command the game store applied, or null before the first. */
  lastCommandType(): CommandType | null;
};

declare global {
  interface Window {
    __wargaming?: TestBridge;
  }
}

/** Installs `window.__wargaming` for the stores; returns the function that removes it. */
export function installTestBridge(
  store: AppStore,
  camera: CameraStore,
  selection: SelectionStore,
): () => void {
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
    commandCount: () => count,
    lastCommandType: () => lastType,
  };
  window.__wargaming = bridge;
  return () => {
    unsubscribe();
    if (window.__wargaming === bridge) {
      delete window.__wargaming;
    }
  };
}
