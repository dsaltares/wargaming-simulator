import type { GameState } from "@wargaming/core/model/game-state.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";
import { BO_CAMP_UNIT, boAboutToLose } from "#test/fixtures/triumph-losses.ts";

const ANN_MEETS_IT =
  "Ann meets the victory condition: Bo has lost 24 points, and Ann 4 points. It counts at the end of a turn.";
const LONGEST_NAME = "W".repeat(40);

const armiesPanel = () => page.getByRole("complementary", { name: "Armies", exact: true });
const victory = () => armiesPanel().getByRole("status", { name: "Victory condition" });
const box = (element: Element) => element.getBoundingClientRect();

async function show(game: GameState, selected: string[] = []): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  const selection = createSelectionStore({ kind: "units", ids: selected });
  await render(
    <App
      store={store}
      selection={selection}
      platform="Windows"
      prefersReducedMotion={() => true}
    />,
  );
  await mountedCamera();
  await chooseToolbarItem(page, "Game", "Armies…");
  await expect.element(armiesPanel()).toBeVisible();
  return store;
}

/** The gap between the panel's heading row and the first player's part. */
function gapAboveFirstPart(): number {
  const panel = armiesPanel().element();
  const heading = panel.querySelector(":scope > div");
  const firstPart = panel.querySelector(":scope > section");
  if (heading === null || firstPart === null) {
    throw new Error("no heading or part in the panel");
  }
  return box(firstPart).top - box(heading).bottom;
}

describe("the victory condition in the Armies panel", () => {
  it("[army.victory#panel] Delete on Bo's camp makes Ann meet it; undo takes it away, redo brings it back", async () => {
    const store = await show(boAboutToLose(), [BO_CAMP_UNIT]);
    await expect.element(victory()).toHaveTextContent("");
    const emptyGap = gapAboveFirstPart();

    await userEvent.keyboard("{Delete}");

    await expect.element(victory()).toHaveTextContent(ANN_MEETS_IT);
    store.undo();
    await expect.element(victory()).toHaveTextContent("");
    expect(gapAboveFirstPart()).toBe(emptyGap);
    store.redo();
    await expect.element(victory()).toHaveTextContent(ANN_MEETS_IT);
  });

  it("[army.victory#panel] with nobody meeting it the empty output leaves no gap", async () => {
    await show(boAboutToLose());
    const panel = armiesPanel().element();
    const gap = Number.parseFloat(getComputedStyle(panel).rowGap);

    expect(gapAboveFirstPart()).toBe(gap);
  });

  it("[army.victory#panel] wraps inside the panel with two names of the greatest length", async () => {
    const other = `${LONGEST_NAME.slice(1)}M`;
    const store = await show({
      ...boAboutToLose(),
      players: [
        { seat: 1, name: LONGEST_NAME, colour: "red" },
        { seat: 2, name: other, colour: "blue" },
      ],
    });
    store.dispatch({ type: "army.take-off", args: { unitIds: [BO_CAMP_UNIT], place: "lost" } });

    await expect
      .element(victory())
      .toHaveTextContent(
        `${LONGEST_NAME} meets the victory condition: ${other} has lost 24 points, and ${LONGEST_NAME} 4 points. It counts at the end of a turn.`,
      );
    const panel = armiesPanel().element();
    expect(panel.scrollWidth).toBe(panel.clientWidth);
    expect(box(victory().element()).right).toBeLessThanOrEqual(box(panel).right);
  });
});
