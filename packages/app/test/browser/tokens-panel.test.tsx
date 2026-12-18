import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const NO_UNIT_TEXT = "Select one unit to edit its tokens.";
const [, S2 = "", , , S5 = ""] = REGIMENT_STAND_IDS;

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const tokensPanel = () => page.getByRole("complementary", { name: "Tokens" });
const dicePanel = () => page.getByRole("complementary", { name: "Dice" });
const placeholder = () => tokensPanel().getByText(NO_UNIT_TEXT, { exact: true });
const panelButton = (name: string) => tokensPanel().getByRole("button", { name, exact: true });
const box = (element: Element) => element.getBoundingClientRect();
const viewSize = () => {
  const { width, height } = box(page.getByRole("main", { name: "3D view" }).element());
  return { width, height };
};
const VIEW = { width: 1280, height: 752 };

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

/** Stands `A`, `B` and `C`, each alone in its unit, the units carrying the given tokens. */
function threeUnits(...tokens: (UnitToken[] | undefined)[]): GameState {
  const game = tableWith(
    standAt("A", SQUARE_25, 0),
    standAt("B", SQUARE_25, -200),
    standAt("C", SQUARE_25, 200),
  );
  return {
    ...game,
    units: game.units.map((unit, i) => {
      const own = tokens[i];
      return own === undefined ? unit : { ...unit, tokens: own };
    }),
  };
}

describe("the Tokens panel", () => {
  let store: AppStore;
  let applied: Command[];

  async function show(game: GameState, selected: Selection = { kind: "units", ids: [] }) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    store.onApplied((command) => applied.push(command));
    await render(<App store={store} selection={createSelectionStore(selected)} />);
  }

  async function openPanel(): Promise<void> {
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(tokensPanel()).toBeVisible();
  }

  /** A new game with its unit selected. */
  async function showSelected(): Promise<string> {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    await show(game, { kind: "units", ids: [unitId] });
    return unitId;
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[token.panel#toggle] Tokens opens a 320 px panel left of Dice and closes it, applying nothing", async () => {
    await show(createNewGame());
    await expect.element(toolbarButton("Tokens")).toHaveAttribute("aria-pressed", "false");
    expect(tokensPanel().query()).toBeNull();
    expect(viewSize()).toEqual(VIEW);

    await openPanel();
    await expect.element(toolbarButton("Tokens")).toHaveAttribute("aria-pressed", "true");
    const alone = box(tokensPanel().element());
    expect({ width: alone.width, right: alone.right }).toEqual({ width: 320, right: 1280 });
    expect(viewSize()).toEqual(VIEW);

    await userEvent.click(toolbarButton("Dice"));
    await expect.element(dicePanel()).toBeVisible();
    const dice = box(dicePanel().element());
    const tokens = box(tokensPanel().element());
    expect({ diceRight: dice.right, tokensRight: tokens.right, tokensWidth: tokens.width }).toEqual(
      { diceRight: 1280, tokensRight: dice.left, tokensWidth: 320 },
    );
    expect(viewSize()).toEqual(VIEW);

    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(toolbarButton("Tokens")).toHaveAttribute("aria-pressed", "false");
    expect(tokensPanel().query()).toBeNull();
    await expect.element(dicePanel()).toBeVisible();
    expect(viewSize()).toEqual(VIEW);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[token.panel-unit#none] reads the placeholder with nothing selected, and the unit once clicked", async () => {
    await show(createNewGame());
    const standId = store.getState().stands[0]?.id ?? "";
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standId}`)).toBeTruthy();
    await openPanel();
    const view = await mountedCamera();

    await expect.element(placeholder()).toBeVisible();
    await expect.element(panelButton("Add Pinned")).toBeDisabled();

    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.element(tokensPanel().getByRole("heading", { name: "Unit 1" })).toBeVisible();
    await expect.element(placeholder()).not.toBeInTheDocument();
    await expect.element(panelButton("Add Pinned")).toBeEnabled();
  });

  it("[token.panel-close#units] clicking units and Escape keep it open; Close Tokens closes it", async () => {
    const game = tableWith(standAt("A", SQUARE_25, 0), standAt("B", SQUARE_25, -200));
    const named = {
      ...game,
      units: game.units.map((unit, i) => ({ ...unit, name: `Unit ${i + 1}` })),
    };
    await show(named);
    await expect.poll(() => getScene()?.getObjectByName("stand:B")).toBeTruthy();
    await openPanel();
    const view = await mountedCamera();
    const clickAt = (point: { x: number; y: number }) =>
      userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, point),
        keys: "[MouseLeft]",
      });

    await clickAt({ x: 0, y: 0 });
    await expect.element(tokensPanel().getByRole("heading", { name: "Unit 1" })).toBeVisible();
    await clickAt({ x: -200, y: 0 });
    await expect.element(tokensPanel().getByRole("heading", { name: "Unit 2" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(placeholder()).toBeVisible();
    expect(store.getState()).toBe(named);

    await userEvent.click(tokensPanel().getByRole("button", { name: "Close Tokens" }));
    await expect.element(tokensPanel()).not.toBeInTheDocument();
    await expect.element(toolbarButton("Tokens")).toHaveAttribute("aria-pressed", "false");
  });

  it("[token.panel-unit#two] reads the placeholder with two units selected", async () => {
    const game = threeUnits();
    const [a = "", b = ""] = game.units.map(({ id }) => id);
    await show(game, { kind: "units", ids: [a, b] });
    await openPanel();

    await expect.element(placeholder()).toBeVisible();
    await expect.element(panelButton("Add Pinned")).toBeDisabled();
  });

  it("[token.panel-rows#add-remove] Add Pinned twice and Remove Pinned once apply counts 1, 2 and 1", async () => {
    const unitId = await showSelected();
    await openPanel();

    await userEvent.click(panelButton("Add Pinned"));
    await userEvent.click(panelButton("Add Pinned"));
    await userEvent.click(panelButton("Remove Pinned"));

    expect(applied).toEqual([1, 2, 1].map((count) => setPinned(unitId, count)));
    await expect
      .element(tokensPanel().getByRole("status", { name: "Pinned" }))
      .toHaveTextContent("1");
    await expect.element(panelButton("Remove Activated")).toBeDisabled();
  });

  it("[token.panel-rows#add-remove] the panel works in measure mode", async () => {
    await showSelected();
    await userEvent.click(toolbarButton("Ruler"));
    await openPanel();

    await userEvent.click(panelButton("Add Pinned"));

    expect(applied.map(({ type }) => type)).toEqual(["unit.set-token"]);
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });

  it("[token.panel-rows#cap] at 99 Pinned, Add Pinned is disabled and Remove Pinned enabled", async () => {
    const game = createNewGame();
    await show(
      {
        ...game,
        units: game.units.map((unit) => ({ ...unit, tokens: [{ kind: "pinned", count: 99 }] })),
      },
      { kind: "units", ids: [game.units[0]?.id ?? ""] },
    );
    await openPanel();

    await expect
      .element(tokensPanel().getByRole("status", { name: "Pinned" }))
      .toHaveTextContent("99");
    await expect.element(panelButton("Add Pinned")).toBeDisabled();
    await expect.element(panelButton("Remove Pinned")).toBeEnabled();
  });

  it("[token.panel-clear#clear] Clear Activated applies one tokens.clear, with nothing selected", async () => {
    await show(
      threeUnits(
        [
          { kind: "activated", count: 1 },
          { kind: "pinned", count: 2 },
        ],
        [{ kind: "activated", count: 1 }],
        [{ kind: "shaken", count: 1 }],
      ),
    );
    await openPanel();

    await userEvent.click(panelButton("Clear Activated from all units"));

    expect(applied).toEqual([{ type: "tokens.clear", args: { kind: "activated" } }]);
    await expect.element(panelButton("Clear Activated from all units")).toBeDisabled();
    await expect.element(panelButton("Clear Shaken from all units")).toBeEnabled();
  });
});

describe("the Tokens panel's wound rows", () => {
  let store: AppStore;
  let applied: Command[];

  /** The 7-stand regiment, selected, with the Tokens panel open. */
  async function showRegiment(): Promise<void> {
    await resetTheme();
    store = createAppStore(regimentOfSeven());
    applied = [];
    store.onApplied((command) => applied.push(command));
    const selection = createSelectionStore({ kind: "units", ids: [REGIMENT_UNIT_ID] });
    await render(<App store={store} selection={selection} />);
    await expect.poll(() => getScene()?.getObjectByName(`stand:${S5}`)).toBeTruthy();
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(tokensPanel()).toBeVisible();
  }

  const woundRow = (label: string) =>
    tokensPanel().getByRole("group", { name: label, exact: true });
  const woundsOf = (label: string) =>
    tokensPanel().getByRole("status", { name: label, exact: true }).element().textContent;
  const focusOutlines = () => {
    const names: string[] = [];
    getScene()?.traverse(({ name }) => {
      if (name.startsWith("stand-focus:")) {
        names.push(name);
      }
    });
    return names;
  };

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[token.panel-wounds#add] Add wound to Stand 2 twice applies wounds 1 then 2", async () => {
    await showRegiment();
    await expect.element(tokensPanel().getByRole("heading", { name: "Wounds" })).toBeVisible();

    await userEvent.click(panelButton("Add wound to Stand 2"));
    await userEvent.click(panelButton("Add wound to Stand 2"));

    expect(applied).toEqual(
      [1, 2].map((wounds) => ({ type: "stand.set-wounds", args: { standId: S2, wounds } })),
    );
    const labels = REGIMENT_STAND_IDS.map((_, i) => `Stand ${i + 1}`);
    await expect.poll(() => labels.map(woundsOf)).toEqual(["0", "2", "0", "0", "0", "0", "0"]);
    await expect.element(panelButton("Remove wound from Stand 1")).toBeDisabled();
    await expect.element(panelButton("Remove wound from Stand 2")).toBeEnabled();
  });

  it("[token.panel-wounds#add] has no wound rows without a panel unit", async () => {
    await resetTheme();
    await render(<App store={createAppStore(createNewGame())} />);
    await userEvent.click(toolbarButton("Tokens"));

    await expect.element(placeholder()).toBeVisible();
    expect(tokensPanel().getByRole("heading", { name: "Wounds" }).query()).toBeNull();
    expect(tokensPanel().getByRole("group").query()).toBeNull();
  });

  it("[token.panel-focus#hover] hovering Stand 5's row outlines S5 only, until the pointer leaves", async () => {
    await showRegiment();

    await userEvent.hover(woundRow("Stand 5"));
    await expect.poll(focusOutlines).toEqual([`stand-focus:${S5}`]);

    await userEvent.unhover(woundRow("Stand 5"));
    await expect.poll(focusOutlines).toEqual([]);
  });

  it("[token.panel-focus#hover] the outline goes when Escape clears the selection under the pointer", async () => {
    await showRegiment();
    await userEvent.hover(woundRow("Stand 5"));
    await expect.poll(focusOutlines).toEqual([`stand-focus:${S5}`]);

    await userEvent.keyboard("{Escape}");

    await expect.element(woundRow("Stand 5")).not.toBeInTheDocument();
    await expect.poll(focusOutlines).toEqual([]);
  });

  it("[token.panel-focus#hover] closing the panel removes the outline", async () => {
    await showRegiment();
    await userEvent.hover(woundRow("Stand 5"));
    await expect.poll(focusOutlines).toEqual([`stand-focus:${S5}`]);

    await userEvent.click(toolbarButton("Tokens"));

    await expect.poll(focusOutlines).toEqual([]);
  });
});

function setPinned(unitId: string, count: number): Command {
  return { type: "unit.set-token", args: { unitId, kind: "pinned", count } };
}
