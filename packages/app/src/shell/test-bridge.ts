import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { CameraParams } from "../logic/camera.ts";
import type { CameraStore } from "../renderer/camera-store.ts";

/** Access for the production e2e test, installed in every build (design §4). */
export type TestBridge = {
  getState(): GameState;
  /** The camera's focus, distance, yaw and pitch. */
  getCamera(): CameraParams;
  /** Moves the camera: the bridge's only write, and it changes only the view. */
  setCamera(params: CameraParams): void;
  /** How many commands the game store has applied since the page loaded. */
  commandCount(): number;
};

declare global {
  interface Window {
    __wargaming?: TestBridge;
  }
}

/** Installs `window.__wargaming` for the stores; returns the function that removes it. */
export function installTestBridge(store: GameStore, camera: CameraStore): () => void {
  let count = 0;
  const unsubscribe = store.subscribe(() => {
    count += 1;
  });
  const bridge: TestBridge = {
    getState: store.getState,
    getCamera: camera.getParams,
    setCamera: camera.setParams,
    commandCount: () => count,
  };
  window.__wargaming = bridge;
  return () => {
    unsubscribe();
    if (window.__wargaming === bridge) {
      delete window.__wargaming;
    }
  };
}
