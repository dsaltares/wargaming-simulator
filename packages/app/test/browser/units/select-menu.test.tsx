import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  menuOutline,
  openToolbarMenu,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const WINDOWS = "Windows";
const MAC = "macOS";
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

function rectStand(id: string, x: number): Stand {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

/** Units holding the 25 × 25 mm rect stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0). */
const threeStands = () => tableWith(rectStand(A, 0), rectStand(B, -200), rectStand(C, 200));

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

/** The "Select" section of the open "Edit" menu: each item's label and hint, and whether it is disabled. */
function selectSection(menu: Locator) {
  const outline = menuOutline(menu);
  const start = outline.findIndex((entry) => "heading" in entry && entry.heading === "Select");
  const end = outline.findIndex((entry, at) => at > start && "heading" in entry);
  return outline.slice(start + 1, end).map((entry) => {
    const label = "item" in entry ? entry.item : "";
    const item = menuItem(menu, label);
    return {
      label,
      hint: item.querySelector("[data-slot=dropdown-menu-shortcut]")?.textContent,
      disabled: isDisabled(item),
    };
  });
}

const openEditMenu = () => openToolbarMenu(page, "Edit");

describe('the "Select" section of the Edit menu', () => {
  let store: AppStore;
  let selection: SelectionStore;

  async function show(game: GameState, platform = WINDOWS) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore();
    await render(<App store={store} selection={selection} platform={platform} />);
    await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function unitsOf(...ids: string[]): Selection {
    const { units } = store.getState();
    return {
      kind: "units",
      ids: ids.map((id) => units.find(({ standIds }) => standIds.includes(id))?.id ?? ""),
    };
  }

  async function choose(item: string) {
    await chooseToolbarItem(page, "Edit", item);
  }

  it("[select.menu#items] Select all selects every unit in game order, Deselect all clears", async () => {
    await show(threeStands());
    const [unitA = ""] = unitsOf(A).ids;
    selection.dispatch({
      type: "click",
      hit: { standId: A, unitId: unitA },
      shift: false,
      alt: true,
    });
    expect(bridge().getSelection()).toEqual({ kind: "stands", ids: [A] });

    const menu = await openEditMenu();
    expect(selectSection(menu)).toEqual([
      { label: "Select all", hint: "Ctrl+A", disabled: false },
      { label: "Deselect all", hint: "Esc", disabled: false },
    ]);
    await userEvent.click(menuItem(menu, "Select all"));
    expect(bridge().getSelection()).toEqual(unitsOf(A, B, C));

    await choose("Deselect all");
    expect(bridge().getSelection().ids).toEqual([]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[select.menu#disabled] a game with no stands disables both items", async () => {
    await show(tableWith());

    const menu = await openEditMenu();

    expect(selectSection(menu).map(({ disabled }) => disabled)).toEqual([true, true]);
  });

  it("[select.menu#disabled] a new game with nothing selected disables only Deselect all", async () => {
    await show(createNewGame());

    const menu = await openEditMenu();

    expect(bridge().getSelection()).toEqual(NOTHING_SELECTED);
    expect(selectSection(menu).map(({ disabled }) => disabled)).toEqual([false, true]);
  });

  it("[select.menu#measure] Select all works with the Ruler tool on", async () => {
    await show(createNewGame());
    const standId = store.getState().stands[0]?.id ?? "";
    await userEvent.click(toolbarButton("Ruler"));

    await choose("Select all");

    expect(bridge().getSelection()).toEqual(unitsOf(standId));
    await expect
      .poll(() => getScene()?.getObjectByName(`stand-selected:${standId}`)?.visible)
      .toBe(true);
    expect(toolbarButton("Ruler").element().getAttribute("aria-pressed")).toBe("true");
  });

  it("[select.menu#mac] Select all reads ⌘A on macOS", async () => {
    await show(createNewGame(), MAC);

    const menu = await openEditMenu();

    expect(selectSection(menu)[0]).toEqual({ label: "Select all", hint: "⌘A", disabled: false });
  });
});
