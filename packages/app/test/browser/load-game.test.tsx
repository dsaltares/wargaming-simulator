import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createMeasureStore, type MeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { frames, mountedCamera } from "./view-helpers.ts";

const STAND = "V1StGXR8_Z5jdHi6B-myT";
const EXAMPLE = `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"${STAND}","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["${STAND}"]}],"rolls":[]},"commands":[{"type":"stand.move","args":{"standId":"${STAND}","to":{"x":300,"y":-200}}}],"step":0}`;
const AWAY: CameraParams = { focus: { x: 300, y: -200 }, distance: 450, yaw: 130, pitch: 60 };

const discardDialog = () => page.getByRole("dialog", { name: "Discard unsaved changes?" });

function expectCameraClose(actual: CameraParams, expected: CameraParams) {
  expect(actual.focus.x).toBeCloseTo(expected.focus.x, 3);
  expect(actual.focus.y).toBeCloseTo(expected.focus.y, 3);
  expect(actual.distance).toBeCloseTo(expected.distance, 3);
  expect(actual.yaw).toBeCloseTo(expected.yaw, 3);
  expect(actual.pitch).toBeCloseTo(expected.pitch, 3);
}

describe("loading a game file", () => {
  let store: AppStore;
  let camera: CameraStore;
  let selection: SelectionStore;
  let measure: MeasureStore;
  let picks: (PickedFile | null)[];
  let pickCount: number;

  async function show() {
    await resetTheme();
    store = createAppStore(createNewGame());
    camera = createCameraStore();
    selection = createSelectionStore();
    measure = createMeasureStore(store.getState);
    picks = [];
    pickCount = 0;
    const files: GameFiles = {
      download: () => undefined,
      pick: () => {
        pickCount += 1;
        return Promise.resolve(picks.shift() ?? null);
      },
      now: () => new Date(2026, 11, 16, 9, 5),
    };
    await render(
      <App
        store={store}
        camera={camera}
        selection={selection}
        measure={measure}
        platform="Windows"
        files={files}
      />,
    );
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standA()}`)).toBeTruthy();
  }

  function standA(): string {
    return store.getState().stands[0]?.id ?? "";
  }

  function moveA(x: number) {
    const result = store.dispatch({
      type: "stand.move",
      args: { standId: standA(), to: { x, y: 0 } },
    });
    expect(result.ok).toBe(true);
  }

  async function choose(item: string) {
    await chooseToolbarItem(page, "Game", item);
  }

  /** Loads a bad file into a saved, moved game; returns the game and history from before. */
  async function loadBad(name: string, text: string) {
    moveA(100);
    await choose("Save game");
    const before = { state: store.getState(), history: store.getHistory() };
    picks.push({ name, text });
    await choose("Load game…");
    return before;
  }

  async function expectRefused(message: string, before: Awaited<ReturnType<typeof loadBad>>) {
    await expect.element(page.getByText(message, { exact: true })).toBeVisible();
    expect(store.getState()).toBe(before.state);
    expect(store.getHistory()).toBe(before.history);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Control}");
  });

  it("[file.load#view] loading resets the camera, clears the selection and turns measure mode off", async () => {
    await show();
    const initial = camera.getParams();
    camera.setParams(AWAY);
    await frames(2);
    selection.dispatch({ type: "added", unitId: store.getState().units[0]?.id ?? "" });
    measure.dispatch({ type: "toggle", tool: "ruler" });
    measure.dispatch({ type: "press", anchor: { kind: "point", at: { x: -100, y: 0 } } });
    measure.dispatch({ type: "move", pointer: { x: 100, y: 0 }, hovered: null });
    measure.dispatch({ type: "release", moved: true });
    expect(measure.getState().shown).not.toBeNull();
    picks.push({ name: "example.json", text: EXAMPLE });

    await choose("Load game…");

    await expect.poll(() => standA()).toBe(STAND);
    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(initial.yaw, 3);
    expectCameraClose(camera.getParams(), initial);
    expect(selection.getSelection().ids).toEqual([]);
    expect(measure.getState().tool).toBeNull();
  });

  it("[file.load#cancel] Ctrl+O opens the picker and prevents the browser's open", async () => {
    await show();
    const state = store.getState();
    const event = new KeyboardEvent("keydown", { key: "o", ctrlKey: true, cancelable: true });

    window.dispatchEvent(event);

    await expect.poll(() => pickCount).toBe(1);
    expect(event.defaultPrevented).toBe(true);
    expect(store.getState()).toBe(state);
  });

  it("[file.load-errors#not-json] a file that isn't JSON is refused with its message", async () => {
    await show();
    const before = await loadBad("notes.json", "hello");

    await expectRefused(`"notes.json" isn't a saved game.`, before);
    expect(pickCount).toBe(1);
  });

  it("[file.unsaved#load] Load game… on an unsaved game asks first, and Discard opens the picker", async () => {
    await show();
    moveA(100);

    await choose("Load game…");
    await expect.element(discardDialog()).toBeVisible();
    expect(pickCount).toBe(0);
    await userEvent.click(discardDialog().getByRole("button", { name: "Discard" }));

    await expect.poll(() => pickCount).toBe(1);
  });
});
