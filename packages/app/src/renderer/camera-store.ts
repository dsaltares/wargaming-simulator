import type { CameraParams } from "#/logic/camera.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** A view the camera jumps to, which needs the 3D view's size: the overview or the dice tray. */
export type CameraJump = "overview" | "tray";

export type CameraView = {
  params: CameraParams;
  /** The jump asked for and not yet taken, if any. */
  jump: CameraJump | null;
  /** Whether Space is held: a left press then pans, so the other edges leave it alone. */
  spaceHeld: boolean;
  /** Whether a drag pan is in progress. */
  panning: boolean;
};

/**
 * The camera's parameters: view state, kept apart from the game state (design §2a). The camera
 * input edge reads and writes it every frame; the toolbar and the test bridge go through it too.
 */
export type CameraStore = ReadableStore<CameraView> & {
  getParams(): CameraParams;
  /** Replaces the parameters; listeners hear about it only when they changed. */
  setParams(params: CameraParams): void;
  /** Asks for the initial overview: the input edge applies it. */
  requestReset(): void;
  /** Asks for the view framing the dice tray: the input edge applies it. */
  requestLookAtTray(): void;
  /** The jump asked for since the last call, if any; clears the request. */
  takeJump(): CameraJump | null;
  /** The input edge publishes the grab here; listeners hear about it only when it changed. */
  setGrab(grab: Pick<CameraView, "spaceHeld" | "panning">): void;
};

/** Where the camera sits before the 3D view has mounted and measured itself. */
const UNMOUNTED: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 };

// req: camera.model, camera.drag-pan
export function createCameraStore(initial: CameraParams = UNMOUNTED): CameraStore {
  const { read, set } = createViewStore<CameraView>({
    params: initial,
    jump: null,
    spaceHeld: false,
    panning: false,
  });
  return {
    ...read,
    getParams: () => read.getState().params,
    setParams: (params) => set({ params }),
    setGrab: set,
    requestReset: () => set({ jump: "overview" }),
    requestLookAtTray: () => set({ jump: "tray" }),
    takeJump() {
      const { jump } = read.getState();
      set({ jump: null });
      return jump;
    },
  };
}
