import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { REGIMENT_STAND_IDS, regimentOfSeven, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem, toolbarItemEnabled } from "#test/browser/toolbar.ts";
import { canvasElement, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const O = "L1ooseOq8_Pw3rTz-k7L5";
const X = "L1ooseXq8_Pw3rTz-k7L5";
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

function game(...stands: [string, number][]): GameState {
  return tableWith(...stands.map(([id, x]) => rectStand(id, x) as Stand));
}

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const deleteEnabled = () => toolbarItemEnabled(page, "Edit", "Delete");
const standIds = (store: AppStore) => store.getState().stands.map(({ id }) => id);

/** The selection of the units holding the given stands, in that order. */
function unitsOf(state: GameState, ...ids: string[]): Selection {
  const unitIds = ids.map(
    (id) => state.units.find(({ standIds: held }) => held.includes(id))?.id ?? "",
  );
  return { kind: "units", ids: unitIds };
}

describe("deleting the selected units or stands", () => {
  let store: AppStore;
  let view: Camera;

  async function show(state: GameState, selected: Selection = NOTHING_SELECTED) {
    await resetTheme();
    store = createAppStore(state);
    await render(<App store={store} selection={createSelectionStore(selected)} />);
    view = await mountedCamera();
    for (const { id } of state.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  async function click(id: string) {
    const stand = store.getState().stands.find((s) => s.id === id);
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
  }

  it("[delete.selected#button] Delete applies one units.remove naming the units of A and C, leaving B", async () => {
    const state = game([A, 0], [B, -200], [C, 200]);
    const selected = unitsOf(state, A, C);
    await show(state, selected);
    const removed: unknown[] = [];
    store.onApplied((command) => removed.push(command));

    await chooseToolbarItem(page, "Edit", "Delete");

    expect(removed).toEqual([{ type: "units.remove", args: { unitIds: selected.ids } }]);
    expect(standIds(store)).toEqual([B]);
    expect(store.getState().units).toEqual(
      state.units.filter(({ standIds: held }) => held.includes(B)),
    );
    expect(bridge().getSelection().ids).toEqual([]);
    expect(await deleteEnabled()).toBe(false);
  });

  it("[delete.selected#keys] Backspace, then a click on B and Delete, remove every stand", async () => {
    const state = game([A, 0], [B, -200]);
    await show(state, unitsOf(state, A));
    const applied: string[] = [];
    store.onApplied((command) => applied.push(command.type));

    await userEvent.keyboard("{Backspace}");
    expect(standIds(store)).toEqual([B]);
    await click(B);
    expect(bridge().getSelection()).toEqual(unitsOf(state, B));
    await userEvent.keyboard("{Delete}");

    expect(applied).toEqual(["units.remove", "units.remove"]);
    expect(store.getState().stands).toEqual([]);
  });

  it("[delete.selected#nothing] with nothing selected the button is disabled and Delete does nothing", async () => {
    await show(createNewGame());

    expect(await deleteEnabled()).toBe(false);
    await userEvent.keyboard("{Delete}");

    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands).toHaveLength(1);
  });

  it("[delete.selected#dialog] Backspace in the Add unit dialog's Name field deletes nothing", async () => {
    const state = createNewGame();
    const id = state.stands[0]?.id ?? "";
    await show(state, unitsOf(state, id));
    await chooseToolbarItem(page, "Add", "Add unit");
    const name = page.getByRole("dialog", { name: "Add unit" }).getByLabelText("Name");

    await userEvent.click(name);
    await userEvent.keyboard("{Backspace}");

    await expect.element(name).toHaveValue("Unit ");
    expect(bridge().commandCount()).toBe(0);
    expect(standIds(store)).toEqual([id]);
    expect(bridge().getSelection()).toEqual(unitsOf(state, id));
  });

  it("[delete.selected] Delete does nothing while the Base menu is open", async () => {
    const state = game([A, 0]);
    await show(state, unitsOf(state, A));
    await chooseToolbarItem(page, "Add", "Add unit");
    await userEvent.click(page.getByRole("dialog", { name: "Add unit" }).getByLabelText("Base"));
    await expect.element(page.getByRole("menu")).toBeVisible();

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", code: "Delete" }));

    expect(bridge().commandCount()).toBe(0);
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{Escape}");
  });

  it("[delete.selected#casualty] Delete removes the selected stand and the regiment refills", async () => {
    const [S2 = "", S7 = ""] = [REGIMENT_STAND_IDS[1], REGIMENT_STAND_IDS[6]];
    await show(regimentOfSeven(), { kind: "stands", ids: [S2] });
    const removed: unknown[] = [];
    store.onApplied((command) => removed.push(command));

    await userEvent.keyboard("{Delete}");

    expect(removed).toEqual([{ type: "stands.remove", args: { standIds: [S2] } }]);
    expect(store.getState().stands.find(({ id }) => id === S7)?.position).toEqual({ x: 25, y: 0 });
    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[delete.selected#loose] Delete applies one loose.remove naming O and X, keeping the stand", async () => {
    const state = createNewGame();
    const looseTokens: LooseToken[] = [
      { id: O, kind: "objective", position: { x: -100, y: 0 }, number: 1 },
      { id: X, kind: "blast", position: { x: 100, y: 0 } },
    ];
    await show({ ...state, looseTokens }, { kind: "loose", ids: [O, X] });
    const removed: unknown[] = [];
    store.onApplied((command) => removed.push(command));

    await userEvent.keyboard("{Delete}");

    expect(removed).toEqual([{ type: "loose.remove", args: { tokenIds: [O, X] } }]);
    expect("looseTokens" in store.getState()).toBe(false);
    expect(store.getState().stands).toEqual(state.stands);
    expect(bridge().getSelection().ids).toEqual([]);
  });
});
