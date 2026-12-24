import { type Camera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { expect } from "vitest";
import { userEvent } from "vitest/browser";
import { selectedStandIds } from "#/logic/selection.ts";
import { getViewCamera } from "#/renderer/scene-access.ts";

export type ScreenPoint = { x: number; y: number };

/** The stands the app's selection covers: those of the selected units, or the selected stands. */
export function selectedStands(): string[] {
  const bridge = window.__wargaming;
  return bridge === undefined ? [] : selectedStandIds(bridge.getSelection(), bridge.getState());
}

export function frames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left === 0) {
        resolve();
      } else {
        requestAnimationFrame(() => step(left - 1));
      }
    };
    step(count);
  });
}

export function canvasElement(): HTMLCanvasElement {
  const canvas = document.querySelector("canvas");
  if (canvas === null) {
    throw new Error("No canvas mounted");
  }
  return canvas;
}

/** The view's Three camera once the camera edge has framed the table. */
export async function mountedCamera(): Promise<Camera> {
  await expect.poll(() => getViewCamera(), { timeout: 5000 }).not.toBeNull();
  const camera = getViewCamera();
  if (camera === null) {
    throw new Error("No camera mounted");
  }
  camera.updateMatrixWorld();
  return camera;
}

/** Normalised device coordinates of a table point (core x, y at height 0). */
export function project(camera: Camera, point: { x: number; y: number }): Vector3 {
  camera.updateMatrixWorld();
  return new Vector3(point.x, 0, -point.y).project(camera);
}

/** The view pixel (from the canvas's top-left corner) showing a table point. */
export function pixelOf(camera: Camera, point: { x: number; y: number }): ScreenPoint {
  const { width, height } = canvasElement().getBoundingClientRect();
  const ndc = project(camera, point);
  return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
}

/** The table point (core x, y) under a view pixel, or null above the horizon. */
export function tablePointAt(camera: Camera, pixel: ScreenPoint): { x: number; y: number } | null {
  const { width, height } = canvasElement().getBoundingClientRect();
  camera.updateMatrixWorld();
  const raycaster = new Raycaster();
  raycaster.setFromCamera(
    new Vector2((pixel.x / width) * 2 - 1, 1 - (pixel.y / height) * 2),
    camera,
  );
  const hit = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
  return hit === null ? null : { x: hit.x, y: -hit.z };
}

/** Dispatches a wheel event at a view pixel; returns whether its default was prevented. */
export function wheelAt(pixel: ScreenPoint, init: WheelEventInit): boolean {
  const canvas = canvasElement();
  const rect = canvas.getBoundingClientRect();
  const event = new WheelEvent("wheel", {
    clientX: rect.left + pixel.x,
    clientY: rect.top + pixel.y,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  canvas.dispatchEvent(event);
  return event.defaultPrevented;
}

/** Records every contextmenu event that reaches the window, and whether it was prevented. */
export function watchContextMenus() {
  const prevented: boolean[] = [];
  const record = (event: MouseEvent) => prevented.push(event.defaultPrevented);
  window.addEventListener("contextmenu", record);
  return { prevented, stop: () => window.removeEventListener("contextmenu", record) };
}

/** A real mouse drag across the canvas with `button`, starting at a view pixel. */
export async function drag(
  button: "MouseLeft" | "MouseRight",
  from: ScreenPoint,
  dx: number,
  dy = 0,
) {
  const target = canvasElement();
  await userEvent.pointer([
    { target, coords: from, keys: `[${button}>]` },
    { target, coords: { x: from.x + dx, y: from.y + dy } },
    { keys: `[/${button}]` },
  ]);
}

function unitLabelShown(): boolean {
  return document.querySelector<HTMLElement>('[data-testid="unit-label"]')?.hidden === false;
}

// One pointer move can take a second on a loaded WebKit runner, poll's whole default budget.
const HOVER_TIMEOUT_MS = 8000;

/**
 * Points at a stand until its unit label shows: the canvas then listens and picks with the
 * camera as drawn. A stand object can be in the scene a while before that, longer under load.
 */
export async function untilStandHovered(camera: Camera, at: { x: number; y: number }) {
  await expect
    .poll(
      async () => {
        await userEvent.pointer({ target: canvasElement(), coords: pixelOf(camera, at) });
        return unitLabelShown();
      },
      { timeout: HOVER_TIMEOUT_MS },
    )
    .toBe(true);
}
