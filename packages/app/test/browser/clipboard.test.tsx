import type { Command } from "@wargaming/core/commands/command.ts";
import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  menuOutline,
  openToolbarMenu,
} from "./toolbar.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const UNIT_A = "unit-A-00000000000000";
const UNIT_B = "unit-B-00000000000000";
const UNIT_C = "unit-C-00000000000000";
const CLIPBOARD_ITEMS = ["Cut", "Copy", "Paste"] as const;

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

const unitsSelected = (...ids: string[]): Selection => ({ kind: "units", ids });

type Shown = {
  camera: CameraStore;
  applied: Command[];
};

async function show(game: GameState, selected: Selection = unitsSelected()): Promise<Shown> {
  await resetTheme();
  const store = createAppStore(game);
  const camera = createCameraStore();
  const selection = createSelectionStore(selected);
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  await render(<App store={store} camera={camera} selection={selection} platform="Windows" />);
  return { camera, applied };
}

function focusAt(camera: CameraStore, x: number, y: number): void {
  camera.setParams({ ...camera.getParams(), focus: { x, y } });
}

const choose = (item: string) => chooseToolbarItem(page, "Edit", item);

/** The "Clipboard" items that are enabled in the "Edit" menu; closes the menu after reading. */
async function enabledClipboardItems(): Promise<string[]> {
  const menu = await openToolbarMenu(page, "Edit");
  const enabled = CLIPBOARD_ITEMS.filter((item) => !isDisabled(menuItem(menu, item)));
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return enabled;
}

function pasted(command: Command | undefined): TablePasteArgs {
  if (command?.type !== "table.paste") {
    throw new Error(`Expected a table.paste, got ${command?.type}`);
  }
  return command.args;
}

describe("copying and cutting the selection", () => {
  it("[clip.copy#units] Copy applies nothing, keeps the selection, and holds the units of A and C in game order", async () => {
    const game = threeUnits();
    const { applied } = await show(game, unitsSelected(UNIT_C, UNIT_A));

    await choose("Copy");

    expect(applied).toEqual([]);
    expect(bridge().getSelection()).toEqual(unitsSelected(UNIT_C, UNIT_A));
    const [unitA, , unitC] = game.units;
    expect(bridge().getClipboard()).toEqual({
      units: [
        { unit: unitA, stands: [game.stands[0]] },
        { unit: unitC, stands: [game.stands[2]] },
      ],
      terrain: [],
      looseTokens: [],
    });
  });

  it("[clip.cut#units] Cut applies one units.remove of A's unit; Paste puts it back at the focus, alone selected", async () => {
    const { camera, applied } = await show(threeUnits(), unitsSelected(UNIT_A));

    await choose("Cut");
    focusAt(camera, 0, 300);
    await choose("Paste");

    expect(applied.map(({ type }) => type)).toEqual(["units.remove", "table.paste"]);
    expect(applied[0]).toEqual({ type: "units.remove", args: { unitIds: [UNIT_A] } });
    const [{ unit, stands }] = pasted(applied[1]).units as [TablePasteArgs["units"][number]];
    expect(unit.name).toBe("Alpha");
    expect(stands.map(({ position }) => position)).toEqual([{ x: 0, y: 300 }]);
    expect(bridge().getSelection()).toEqual(unitsSelected(unit.id));
  });
});

describe("pasting", () => {
  it("[clip.paste#twice] pasting twice adds Unit 2 at the first focus and Unit 3 at the second, with new IDs", async () => {
    const game = createNewGame();
    const [original] = game.units;
    const { camera, applied } = await show(game, unitsSelected(original?.id ?? ""));
    await choose("Copy");

    focusAt(camera, 300, 200);
    await choose("Paste");
    focusAt(camera, -300, 200);
    await choose("Paste");

    expect(applied.map(({ type }) => type)).toEqual(["table.paste", "table.paste"]);
    const adds = applied.map((command) => pasted(command).units);
    const at = [
      { x: 300, y: 200 },
      { x: -300, y: 200 },
    ];
    const ids = new Set([original?.id, ...game.stands.map(({ id }) => id)]);
    for (const [index, [added]] of adds.entries()) {
      const { unit, stands } = added ?? { unit: undefined, stands: [] };
      expect(unit?.name).toBe(`Unit ${index + 2}`);
      expect(unit?.formation).toEqual({ type: "skirmish", chain: 25, spread: 229 });
      expect(stands.map(({ base, facing, position }) => ({ base, facing, position }))).toEqual([
        { base: SQUARE_25, facing: 0, position: at[index] },
      ]);
      for (const id of [unit?.id ?? "", ...stands.map((stand) => stand.id)]) {
        expect(id).toHaveLength(21);
        expect(ids.has(id)).toBe(false);
        ids.add(id);
      }
    }
    expect(bridge().getSelection()).toEqual(unitsSelected(adds[1]?.[0]?.unit.id ?? ""));
  });
});

describe("the Clipboard section of the Edit menu", () => {
  it("[clip.menu#items] Edit begins with Clipboard: Cut, Copy and Paste with their hints", async () => {
    await show(createNewGame());

    const menu = await openToolbarMenu(page, "Edit");

    expect(menuOutline(menu).slice(0, 4)).toEqual([
      { heading: "Clipboard" },
      { item: "Cut" },
      { item: "Copy" },
      { item: "Paste" },
    ]);
    const shown = CLIPBOARD_ITEMS.map(
      (item) =>
        menuItem(menu, item).querySelector('[data-slot="dropdown-menu-shortcut"]')?.textContent,
    );
    expect(shown).toEqual(["Ctrl+X", "Ctrl+C", "Ctrl+V"]);
  });

  it("[clip.menu#enabled] none, then Cut and Copy, then all three, then none with the Ruler on", async () => {
    const game = createNewGame();
    await show(game);

    expect(await enabledClipboardItems()).toEqual([]);
    await choose("Select all");
    expect(await enabledClipboardItems()).toEqual(["Cut", "Copy"]);
    await choose("Copy");
    expect(await enabledClipboardItems()).toEqual(["Cut", "Copy", "Paste"]);
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Ruler" }));
    expect(await enabledClipboardItems()).toEqual([]);
  });
});
