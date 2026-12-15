import type { CameraParams } from "../logic/camera.ts";

/**
 * The camera's parameters: view state, kept apart from the game state (design §2a). The camera
 * input edge reads and writes it every frame; the toolbar and the test bridge go through it too.
 */
export type CameraStore = {
  getParams(): CameraParams;
  /** Replaces the parameters; listeners hear about it only when they changed. */
  setParams(params: CameraParams): void;
  /** Asks for the initial overview, which needs the view's size: the input edge applies it. */
  requestReset(): void;
  /** Whether a reset was asked for since the last call; clears the request. */
  takeReset(): boolean;
  /** Called on every change and reset request; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

/** Where the camera sits before the 3D view has mounted and measured itself. */
const UNMOUNTED: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 };

// req: camera.model
export function createCameraStore(initial: CameraParams = UNMOUNTED): CameraStore {
  let params = initial;
  let resetRequested = false;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    getParams: () => params,
    setParams(next) {
      if (next !== params) {
        params = next;
        notify();
      }
    },
    requestReset() {
      resetRequested = true;
      notify();
    },
    takeReset() {
      const requested = resetRequested;
      resetRequested = false;
      return requested;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
