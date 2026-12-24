import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  untilStandHovered,
} from "./view-helpers.ts";

export type TablePoint = { x: number; y: number };

export const A = "stand-A-0000000000000";
export const B = "stand-B-0000000000000";
export const CLOSE_VIEW: CameraParams = { focus: { x: 0, y: 0 }, distance: 500, yaw: 0, pitch: 0 };

export function rect(id: string, x: number, y = 0) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y }, facing: 0 };
}

export function round(id: string, x: number, y = 0) {
  return { id, base: { shape: "round", diameter: 25 }, position: { x, y }, facing: 0 };
}

export function gameWith(...stands: ReturnType<typeof rect | typeof round>[]): GameState {
  return tableWith(...(stands as Stand[]));
}

export function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("the test bridge is not installed");
  }
  return found;
}

export function label() {
  return page.getByTestId("measure-label");
}

export function drawn(name: "measure-ruler" | "measure-ring"): boolean {
  return getScene()?.getObjectByName(name) !== undefined;
}

export type ShowOptions = { units?: "in" | "cm"; camera?: CameraParams; key?: "KeyM" | "KeyR" };

/** Renders the app on the game, with the units and camera given, and turns a measure tool on. */
export async function showMeasuring(
  game: GameState,
  { units, camera, key = "KeyM" }: ShowOptions,
): Promise<{ store: AppStore; view: Camera }> {
  await resetTheme();
  if (units !== undefined) {
    localStorage.setItem("wargaming.units", `"${units}"`);
  }
  const store = createAppStore(game);
  await render(<App store={store} />);
  let view = await mountedCamera();
  if (camera !== undefined) {
    bridge().setCamera(camera);
    await frames(2);
    view = await mountedCamera();
  }
  for (const { id } of game.stands) {
    await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
  }
  for (const { id } of game.looseTokens ?? []) {
    await expect.poll(() => getScene()?.getObjectByName(`loose:${id}`)).toBeTruthy();
  }
  const [first] = game.stands;
  if (first !== undefined) {
    await untilStandHovered(view, first.position);
  }
  await userEvent.keyboard(`{${key}}`);
  expect(bridge().getMeasurement()?.tool).toBe(key === "KeyM" ? "ruler" : "range");
  return { store, view };
}

/** A left-drag over table points, released at the last one. */
export async function dragOver(view: Camera, from: TablePoint, ...through: TablePoint[]) {
  const target = canvasElement();
  await userEvent.pointer([
    { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
    ...through.map((point) => ({ target, coords: pixelOf(view, point) })),
    { keys: "[/MouseLeft]" },
  ]);
  await frames(2);
}
