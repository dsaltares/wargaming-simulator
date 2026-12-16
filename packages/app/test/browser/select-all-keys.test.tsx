import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const WINDOWS = "Windows";
const MAC = "macOS";
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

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

function ctrlA(target: EventTarget, meta = false): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "a",
    ctrlKey: !meta,
    metaKey: meta,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe("Ctrl+A in the app", () => {
  let store: AppStore;
  let selection: SelectionStore;
  let view: Camera;

  async function show(game: GameState, platform: string) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore();
    await render(<App store={store} selection={selection} platform={platform} />);
    view = await mountedCamera();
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

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Control}{/Meta}");
  });

  it("[select.all-keys#windows] Ctrl+A selects every unit in game order and is prevented", async () => {
    await show(threeStands(), WINDOWS);
    expect(bridge().getSelection()).toEqual(NOTHING_SELECTED);

    const event = ctrlA(window);

    expect(bridge().getSelection()).toEqual(unitsOf(A, B, C));
    expect(event.defaultPrevented).toBe(true);
  });

  it("[select.all-keys#windows] Ctrl+A works with the Ruler tool on", async () => {
    await show(threeStands(), WINDOWS);
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Ruler" }));

    await userEvent.keyboard("{Control>}a{/Control}");

    expect(bridge().getSelection()).toEqual(unitsOf(A, B, C));
  });

  it("[select.all-keys#mac] Ctrl+A does nothing on macOS, Cmd+A selects the unit", async () => {
    await show(createNewGame(), MAC);
    const standId = store.getState().stands[0]?.id ?? "";

    await userEvent.keyboard("{Control>}a{/Control}");
    expect(bridge().getSelection()).toEqual(NOTHING_SELECTED);
    await userEvent.keyboard("{Meta>}a{/Meta}");

    expect(bridge().getSelection()).toEqual(unitsOf(standId));
  });

  it("[select.all-keys#paused] Ctrl+A does nothing in the Name field or during a box", async () => {
    await show(threeStands(), WINDOWS);
    const [unitA = ""] = unitsOf(A).ids;
    selection.dispatch({
      type: "click",
      hit: { standId: A, unitId: unitA },
      shift: false,
      alt: false,
    });

    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Edit unit" }));
    await userEvent.click(page.getByRole("menuitem", { name: "Rename…" }));
    const name = page.getByRole("dialog", { name: "Rename unit" }).getByLabelText("Name");
    await userEvent.click(name);
    const event = ctrlA(name.element());
    expect(event.defaultPrevented).toBe(false);
    expect(bridge().getSelection()).toEqual(unitsOf(A));
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: -500, y: 300 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: -300, y: 100 }) },
    ]);
    await userEvent.keyboard("{Control>}a{/Control}");

    expect(bridge().getSelection()).toEqual(unitsOf(A));
  });
});
