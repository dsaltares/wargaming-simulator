import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { Color, type Light, type Material, Mesh, type Object3D, Texture } from "three";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { THEME_STORAGE_KEY } from "#/theme/theme-choice.ts";
import { dragOver, drawn } from "./measure-helpers.tsx";
import { chooseTheme, htmlIsDark, resetTheme } from "./theme-helpers.tsx";
import { frames, mountedCamera } from "./view-helpers.ts";

const AWAY: CameraParams = { focus: { x: 100, y: -50 }, distance: 500, yaw: 40, pitch: 0 };

function colourOf(value: unknown): string | null {
  if (value instanceof Color) {
    return value.getHexString();
  }
  return value instanceof Texture ? value.name : null;
}

function materialsUnder(object: Object3D | undefined): Material[] {
  const found: Material[] = [];
  object?.traverse((child) => {
    if (child instanceof Mesh || "isLine" in child) {
      found.push(...[(child as Mesh).material].flat());
    }
  });
  return found;
}

/** Each face texture's pixels, which carry the die's face and ink colours. */
function dieArt(): string[] {
  return materialsUnder(getScene()?.getObjectByName("die:0")).map((material) => {
    const image = (material as Material & { map?: Texture }).map?.image as HTMLCanvasElement;
    return image.toDataURL();
  });
}

/** The view's background, lights, die colours and ruler colour. */
function look() {
  const scene = getScene();
  const lights: string[] = [];
  scene?.traverse((object) => {
    if ((object as Light).isLight) {
      const light = object as Light;
      lights.push(`${light.type}:${light.color.getHexString()}:${light.intensity}`);
    }
  });
  const ruler = materialsUnder(scene?.getObjectByName("measure-ruler")).map((material) =>
    colourOf((material as Material & { color?: Color }).color),
  );
  return { background: colourOf(scene?.background), lights, dice: dieArt(), ruler };
}

async function showRolled(camera: CameraStore = createCameraStore()) {
  const store = createAppStore(tableWith());
  const screen = await render(
    <App store={store} camera={camera} prefersReducedMotion={() => true} />,
  );
  const view = await mountedCamera();
  const args = { dice: [{ kind: "d6" as const, face: 4 }], target: null, seed: 7 };
  expect(store.dispatch({ type: "dice.roll", args }).ok).toBe(true);
  await expect.poll(() => getScene()?.getObjectByName("die:0")).toBeTruthy();
  await frames(2);
  return { screen, view };
}

describe("the 3D view ignores the theme", () => {
  it("[theme.canvas#switch] choosing Dark changes neither the scene's colours nor the camera", async () => {
    await resetTheme();
    const camera = createCameraStore();
    const { view } = await showRolled(camera);
    await userEvent.keyboard("{KeyM}");
    await dragOver(view, { x: -50, y: 0 }, { x: 50, y: 0 });
    camera.setParams(AWAY);
    await frames(2);
    await expect.poll(() => drawn("measure-ruler")).toBe(true);
    const before = look();
    expect(before.ruler.length).toBeGreaterThan(0);
    expect(before.dice).toHaveLength(6);

    await chooseTheme("dark");
    await expect.poll(htmlIsDark).toBe(true);
    await frames(2);

    expect(look()).toEqual(before);
    expect(camera.getParams()).toEqual(AWAY);
  });

  it("[theme.canvas#load] the same game loads with the same background, lights and dice in both themes", async () => {
    await resetTheme();
    const light = await showRolled();
    const inLight = look();
    await light.screen.unmount();

    localStorage.setItem(THEME_STORAGE_KEY, '"dark"');
    await showRolled();
    await expect.poll(htmlIsDark).toBe(true);

    expect(look()).toEqual(inLight);
  });
});
