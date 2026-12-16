import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const WINDOWS = "Windows";
const MAC = "macOS";

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const step = () => bridge().getHistory().step;
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

describe("undo and redo in the app", () => {
  let store: AppStore;
  let camera: CameraStore;
  let selection: SelectionStore;
  let view: Camera;

  async function show(platform = WINDOWS) {
    await resetTheme();
    store = createAppStore(createNewGame());
    camera = createCameraStore();
    selection = createSelectionStore();
    await render(<App store={store} camera={camera} selection={selection} platform={platform} />);
    view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standA()}`)).toBeTruthy();
  }

  function standA(): string {
    return store.getState().stands[0]?.id ?? "";
  }

  function positionOfA() {
    return store.getState().stands.find(({ id }) => id === standA())?.position;
  }

  function unitId(): string {
    return store.getState().units[0]?.id ?? "";
  }

  function moveA(x: number) {
    const result = store.dispatch({
      type: "stand.move",
      args: { standId: standA(), to: { x, y: 0 } },
    });
    expect(result.ok).toBe(true);
  }

  async function pressEach(keys: readonly string[]): Promise<number[]> {
    const steps: number[] = [];
    for (const key of keys) {
      await userEvent.keyboard(key);
      steps.push(step());
    }
    return steps;
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Shift}{/Control}{/Meta}");
  });

  it("[history.controls#enabled] Undo and Redo follow a drag and a click on Undo", async () => {
    await show();
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);
    expect(step()).toBe(1);
    await expect.element(toolbarButton("Undo")).toBeEnabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();

    await userEvent.click(toolbarButton("Undo"));
    expect(positionOfA()).toEqual({ x: 0, y: 0 });
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeEnabled();
  });

  it("[history.controls#measure] Undo and Redo are disabled while measure mode is on", async () => {
    await show();
    moveA(100);
    await expect.element(toolbarButton("Undo")).toBeEnabled();

    await userEvent.click(toolbarButton("Ruler"));
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();

    await userEvent.click(toolbarButton("Ruler"));
    await expect.element(toolbarButton("Undo")).toBeEnabled();
  });

  it("[history.keys#windows] Ctrl+Z, Ctrl+Y, Ctrl+Z, Ctrl+Shift+Z give steps 1, 2, 1, 2", async () => {
    await show(WINDOWS);
    moveA(100);
    moveA(200);

    const steps = await pressEach([
      "{Control>}z{/Control}",
      "{Control>}y{/Control}",
      "{Control>}z{/Control}",
      "{Control>}{Shift>}Z{/Shift}{/Control}",
    ]);

    expect(steps).toEqual([1, 2, 1, 2]);
  });

  it("[history.keys#mac] Ctrl+Z, Cmd+Z, Cmd+Shift+Z give steps 2, 1, 2", async () => {
    await show(MAC);
    moveA(100);
    moveA(200);

    const steps = await pressEach([
      "{Control>}z{/Control}",
      "{Meta>}z{/Meta}",
      "{Meta>}{Shift>}Z{/Shift}{/Meta}",
    ]);

    expect(steps).toEqual([2, 1, 2]);
  });

  it("[history.keys#windows] Ctrl+Y is prevented from reaching the browser", async () => {
    await show(WINDOWS);
    moveA(100);
    const event = new KeyboardEvent("keydown", { key: "y", ctrlKey: true, cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it("[history.keys#paused] Ctrl+Z does nothing in measure mode, the Rename dialog or a drag", async () => {
    await show(WINDOWS);
    moveA(100);

    await userEvent.click(toolbarButton("Ruler"));
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(step()).toBe(1);
    await userEvent.click(toolbarButton("Ruler"));

    selection.dispatch({
      type: "click",
      hit: { standId: standA(), unitId: unitId() },
      shift: false,
      alt: false,
    });
    await userEvent.click(toolbarButton("Edit unit"));
    await userEvent.click(page.getByRole("menuitem", { name: "Rename…" }));
    const name = page.getByRole("dialog", { name: "Rename unit" }).getByLabelText("Name");
    await userEvent.click(name);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(step()).toBe(1);
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 100, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
    ]);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(step()).toBe(1);
  });

  it("[history.view#selection] undoing Add unit drops U2 from the selection and keeps the camera", async () => {
    await show();
    await userEvent.click(toolbarButton("Add unit"));
    const dialog = page.getByRole("dialog", { name: "Add unit" });
    await userEvent.click(dialog.getByRole("button", { name: "Add", exact: true }));
    await expect.element(dialog).not.toBeInTheDocument();
    const added = store.getState().units[1]?.id ?? "";
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [added] });
    const params = camera.getParams();
    camera.setParams({ ...params, focus: { x: params.focus.x + 150, y: params.focus.y - 80 } });
    const panned = camera.getParams();

    await userEvent.click(toolbarButton("Undo"));
    expect(store.getState().units.some(({ id }) => id === added)).toBe(false);
    expect(bridge().getSelection().ids).toEqual([]);

    await userEvent.click(toolbarButton("Redo"));
    expect(store.getState().units.some(({ id }) => id === added)).toBe(true);
    expect(bridge().getSelection().ids).toEqual([]);
    expect(camera.getParams()).toEqual(panned);
  });
});
