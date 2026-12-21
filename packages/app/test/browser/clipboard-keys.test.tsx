import type { Command } from "@wargaming/core/commands/command.ts";
import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { CLIPBOARD_KEY, type ClipboardStorage, memoryStorage } from "#/renderer/clipboard-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, isDisabled, menuItem, openToolbarMenu } from "./toolbar.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

const WINDOWS = "Windows";
const MAC = "macOS";
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const SQUARE_20: Base = { shape: "rect", width: 20, depth: 20 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const UNIT_A = "unit-A-00000000000000";
const UNIT_B = "unit-B-00000000000000";
const UNIT_C = "unit-C-00000000000000";

/** The game of `clip.copy#units`: one-stand units holding A at (0, 0), B at (-200, 0) and C at (200, 0). */
function threeUnits(): GameState {
  const unit = (id: string, standId: string, name: string, x: number) => ({
    unit: unitOf(id, [standId], undefined, name),
    stands: [standAt(standId, SQUARE_25, x)],
  });
  return tableWithUnits(
    unit(UNIT_A, A, "Alpha", 0),
    unit(UNIT_B, B, "Bravo", -200),
    unit(UNIT_C, C, "Charlie", 200),
  );
}

/** A new game plus the regiment of `state.add-unit#regiment`. */
function withRegiment(): GameState {
  const game = createNewGame();
  const ids = ["S1-000000000000000000", "S2-000000000000000000", "S3-000000000000000000"];
  const stands = [
    standAt(ids[0] ?? "", SQUARE_20, 100, 100),
    standAt(ids[1] ?? "", SQUARE_20, 120, 100),
    standAt(ids[2] ?? "", SQUARE_20, 100, 80),
  ];
  const unit = unitOf("Spearmen-000000000000", ids, { type: "close-order", files: 2 }, "Spearmen");
  return { ...game, stands: [...game.stands, ...stands], units: [...game.units, unit] };
}

const unitsSelected = (...ids: string[]): Selection => ({ kind: "units", ids });

type Shown = { camera: CameraStore; view: Camera; applied: Command[] };

type ShowOptions = { selected?: Selection; platform?: string; clipboard?: ClipboardStorage };

async function show(game: GameState, options: ShowOptions = {}): Promise<Shown> {
  await resetTheme();
  const store = createAppStore(game);
  const camera = createCameraStore();
  const selection = createSelectionStore(options.selected ?? unitsSelected());
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  await render(
    <App
      store={store}
      camera={camera}
      selection={selection}
      platform={options.platform ?? WINDOWS}
      clipboard={options.clipboard}
    />,
  );
  const view = await mountedCamera();
  for (const { id } of game.stands) {
    await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
  }
  return { camera, view, applied };
}

function focusAt(camera: CameraStore, x: number, y: number): void {
  camera.setParams({ ...camera.getParams(), focus: { x, y } });
}

/** Dispatches Ctrl+`key` (Cmd with `meta`) at `target`; returns the event to read its default. */
function press(key: string, target: EventTarget = document.body, meta = false): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: !meta,
    metaKey: meta,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

/** Moves the pointer over the canvas pixel showing a table point, to the sub-pixel. */
function pointAt(view: Camera, point: { x: number; y: number }): void {
  const canvas = canvasElement();
  const rect = canvas.getBoundingClientRect();
  const pixel = pixelOf(view, point);
  canvas.dispatchEvent(
    new PointerEvent("pointermove", {
      clientX: rect.left + pixel.x,
      clientY: rect.top + pixel.y,
      bubbles: true,
    }),
  );
}

function pasted(command: Command | undefined): TablePasteArgs {
  if (command?.type !== "table.paste") {
    throw new Error(`Expected a table.paste, got ${command?.type}`);
  }
  return command.args;
}

function pastedPositions(command: Command | undefined) {
  return pasted(command).units.flatMap(({ stands }) => stands.map(({ position }) => position));
}

async function pasteEnabled(): Promise<boolean> {
  const menu = await openToolbarMenu(page, "Edit");
  const enabled = !isDisabled(menuItem(menu, "Paste"));
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return enabled;
}

afterEach(async () => {
  await userEvent.pointer({ keys: "[/MouseLeft]" });
  document.getSelection()?.removeAllRanges();
});

describe("Ctrl+X, Ctrl+C and Ctrl+V", () => {
  it("[clip.keys#windows] Ctrl+X removes A's unit, Ctrl+V pastes it at the pointer, both prevented", async () => {
    const { view, applied } = await show(threeUnits(), { selected: unitsSelected(UNIT_A) });
    pointAt(view, { x: 0, y: 300 });

    const cut = press("x");
    // The shell enables Ctrl+V when it renders the clipboard it now holds.
    await frames(2);
    const paste = press("v");

    expect(applied.map(({ type }) => type)).toEqual(["units.remove", "table.paste"]);
    expect(applied.some(({ type }) => type === "stands.remove")).toBe(false);
    expect(applied[0]).toEqual({ type: "units.remove", args: { unitIds: [UNIT_A] } });
    expect(pastedPositions(applied[1])).toEqual([{ x: 0, y: 300 }]);
    expect(cut.defaultPrevented).toBe(true);
    expect(paste.defaultPrevented).toBe(true);
  });

  it("[clip.keys#windows] upper case X and C work too, and Ctrl+C copies", async () => {
    const { applied } = await show(threeUnits(), { selected: unitsSelected(UNIT_A) });

    expect(press("C").defaultPrevented).toBe(true);
    expect(
      bridge()
        .getClipboard()
        ?.units.map(({ unit }) => unit.id),
    ).toEqual([UNIT_A]);
    expect(applied).toEqual([]);
    expect(press("X").defaultPrevented).toBe(true);
    expect(applied.map(({ type }) => type)).toEqual(["units.remove"]);
  });

  it("[clip.keys#mac] on macOS Ctrl+C copies nothing, Cmd+C copies the unit", async () => {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    await show(game, { selected: unitsSelected(unitId), platform: MAC });

    press("c");
    expect(bridge().getClipboard()).toBeNull();
    press("c", document.body, true);

    expect(
      bridge()
        .getClipboard()
        ?.units.map(({ unit }) => unit.id),
    ).toEqual([unitId]);
  });

  it("[clip.keys#paused] Ctrl+V does nothing in the Name field, in measure mode or mid-drag", async () => {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    const { view, applied } = await show(game, { selected: unitsSelected(unitId) });
    await chooseToolbarItem(page, "Edit", "Copy");

    await chooseToolbarItem(page, "Edit", "Edit unit", "Rename…");
    const name = page.getByRole("dialog", { name: "Rename unit" }).getByLabelText("Name");
    await userEvent.click(name);
    const inField = press("v", name.element());
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

    const ruler = page.getByRole("toolbar").getByRole("button", { name: "Ruler" });
    await userEvent.click(ruler);
    press("v");
    await userEvent.click(ruler);

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 200, y: 0 }) },
    ]);
    press("v");

    expect(inField.defaultPrevented).toBe(false);
    expect(applied).toEqual([]);
  });

  it("[clip.keys#text] Ctrl+C and Ctrl+X with a roll log line selected leave the text to the browser", async () => {
    const game = createNewGame();
    const { applied } = await show(game, { selected: unitsSelected(game.units[0]?.id ?? "") });
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Dice" }));
    const dice = page.getByRole("complementary", { name: "Dice" });
    await userEvent.click(dice.getByRole("button", { name: "Roll", exact: true }));
    const line = dice.getByRole("list", { name: "Roll log" }).getByRole("listitem").first();
    document.getSelection()?.selectAllChildren(line.element());

    const copy = press("c");
    const cut = press("x");

    expect(copy.defaultPrevented).toBe(false);
    expect(cut.defaultPrevented).toBe(false);
    expect(bridge().getClipboard()).toBeNull();
    expect(applied.map(({ type }) => type)).toEqual(["dice.roll"]);
  });
});

describe("where a paste goes", () => {
  it("[clip.place#pointer] Ctrl+V with the pointer over (200.4, -99.6) pastes the stand at (200, -100)", async () => {
    const game = createNewGame();
    const { camera, view, applied } = await show(game, {
      selected: unitsSelected(game.units[0]?.id ?? ""),
    });
    press("c");
    await frames(2);
    expect(camera.getParams().focus).toEqual({ x: 0, y: 0 });

    pointAt(view, { x: 200.4, y: -99.6 });
    press("v");

    expect(pastedPositions(applied[0])).toEqual([{ x: 200, y: -100 }]);
  });

  it("[clip.place#off-table] Ctrl+V with the pointer over the Game button pastes at the focus (300, 200)", async () => {
    const game = createNewGame();
    const { camera, applied } = await show(game, {
      selected: unitsSelected(game.units[0]?.id ?? ""),
    });
    press("c");
    await frames(2);
    focusAt(camera, 300, 200);
    await userEvent.hover(canvasElement());
    await userEvent.hover(page.getByRole("toolbar").getByRole("button", { name: "Game" }));

    press("v");

    expect(pastedPositions(applied[0])).toEqual([{ x: 300, y: 200 }]);
  });

  it("[clip.place#layout] the pasted regiment keeps its layout about the focus (-300, 0)", async () => {
    const game = withRegiment();
    const { camera, applied } = await show(game, {
      selected: unitsSelected("Spearmen-000000000000"),
    });
    await chooseToolbarItem(page, "Edit", "Copy");
    focusAt(camera, -300, 0);

    await chooseToolbarItem(page, "Edit", "Paste");

    const [{ stands }] = pasted(applied[0]).units as [TablePasteArgs["units"][number]];
    expect(stands.map(({ position, facing }) => ({ position, facing }))).toEqual([
      { position: { x: -310, y: 10 }, facing: 0 },
      { position: { x: -290, y: 10 }, facing: 0 },
      { position: { x: -310, y: -10 }, facing: 0 },
    ]);
  });
});

describe("an unreadable clipboard", () => {
  const format =
    '{"format":"wargaming-clipboard","version":1,"paste":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}],"terrain":[],"looseTokens":[]}}';

  for (const [label, text] of [
    ["nonsense", "nonsense"],
    ["{}", "{}"],
    ["version 2", format.replace('"version":1', '"version":2')],
  ] as const) {
    it(`[clip.storage#garbage] with ${label} stored, Paste is disabled and Ctrl+V applies nothing`, async () => {
      const storage = memoryStorage();
      storage.setItem(CLIPBOARD_KEY, text);
      const { applied } = await show(createNewGame(), { clipboard: storage });

      expect(await pasteEnabled()).toBe(false);
      const event = press("v");

      expect(event.defaultPrevented).toBe(false);
      expect(applied).toEqual([]);
    });
  }
});
