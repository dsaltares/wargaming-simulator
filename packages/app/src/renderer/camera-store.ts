import type { CameraParams } from "#/logic/camera.ts";

/** A view the camera jumps to, which needs the 3D view's size: the overview or the dice tray. */
export type CameraJump = "overview" | "tray";

/**
 * The camera's parameters: view state, kept apart from the game state (design §2a). The camera
 * input edge reads and writes it every frame; the toolbar and the test bridge go through it too.
 */
export type CameraStore = {
  getParams(): CameraParams;
  /** Replaces the parameters; listeners hear about it only when they changed. */
  setParams(params: CameraParams): void;
  /** Asks for the initial overview: the input edge applies it. */
  requestReset(): void;
  /** Asks for the view framing the dice tray: the input edge applies it. */
  requestLookAtTray(): void;
  /** The jump asked for since the last call, if any; clears the request. */
  takeJump(): CameraJump | null;
  /** Whether Space is held: a left press then pans, so the other edges leave it alone. */
  isSpaceHeld(): boolean;
  /** Whether a drag pan is in progress. */
  isPanning(): boolean;
  /** The input edge publishes the grab here; listeners hear about it only when it changed. */
  setGrab(grab: { spaceHeld: boolean; panning: boolean }): void;
  /** Called on every change and reset request; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

/** Where the camera sits before the 3D view has mounted and measured itself. */
const UNMOUNTED: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 };

// req: camera.model, camera.drag-pan
export function createCameraStore(initial: CameraParams = UNMOUNTED): CameraStore {
  let params = initial;
  let jump: CameraJump | null = null;
  let grab = { spaceHeld: false, panning: false };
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
    isSpaceHeld: () => grab.spaceHeld,
    isPanning: () => grab.panning,
    setGrab(next) {
      if (next.spaceHeld !== grab.spaceHeld || next.panning !== grab.panning) {
        grab = next;
        notify();
      }
    },
    requestReset() {
      jump = "overview";
      notify();
    },
    requestLookAtTray() {
      jump = "tray";
      notify();
    },
    takeJump() {
      const requested = jump;
      jump = null;
      return requested;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
