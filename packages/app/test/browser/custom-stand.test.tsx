import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const SIZE_ERROR = "Enter a whole number from 1 to 300.";

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

function addedStands(before: GameState, after: GameState): Stand[] {
  const known = new Set(before.stands.map(({ id }) => id));
  return after.stands.filter(({ id }) => !known.has(id));
}

const dialog = () => page.getByRole("dialog", { name: "Custom stand" });
const addButton = () => dialog().getByRole("button", { name: "Add", exact: true });

async function openCustom() {
  await userEvent.click(page.getByRole("button", { name: "Add stand" }));
  await userEvent.click(page.getByRole("menuitem", { name: "Custom…" }));
  await expect.element(dialog()).toBeVisible();
}

describe("custom stand dialog", () => {
  let store: AppStore;

  async function show() {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} />);
    await mountedCamera();
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 300, y: 200 } });
  }

  it("[add.custom#rect] adds a 40 × 30 rectangle at the focus and closes", async () => {
    await show();
    const before = store.getState();
    await openCustom();
    expect(dialog().getByRole("radiogroup", { name: "Shape" }).element().textContent).toBe(
      "RectangleRoundOval",
    );
    await expect.element(dialog().getByRole("radio", { name: "Rectangle" })).toBeChecked();

    await userEvent.fill(dialog().getByLabelText("Width"), "40");
    await userEvent.fill(dialog().getByLabelText("Depth"), "30");
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("stand.add");
    const added = addedStands(before, store.getState());
    expect(added).toMatchObject([
      { base: { shape: "rect", width: 40, depth: 30 }, position: { x: 300, y: 200 } },
    ]);
  });

  it("[add.custom#round] adds a round base of diameter 45", async () => {
    await show();
    const before = store.getState();
    await openCustom();

    await userEvent.click(dialog().getByRole("radio", { name: "Round" }));
    await expect.element(dialog().getByLabelText("Width")).not.toBeInTheDocument();
    await userEvent.fill(dialog().getByLabelText("Diameter"), "45");
    await userEvent.click(addButton());

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("stand.add");
    expect(addedStands(before, store.getState()).map((stand) => stand.base)).toEqual([
      { shape: "round", diameter: 45 },
    ]);
  });

  it("oval takes Width and Depth", async () => {
    await show();
    const before = store.getState();
    await openCustom();

    await userEvent.click(dialog().getByRole("radio", { name: "Oval" }));
    await userEvent.fill(dialog().getByLabelText("Width"), "42");
    await userEvent.fill(dialog().getByLabelText("Depth"), "75");
    await userEvent.click(addButton());

    expect(addedStands(before, store.getState()).map((stand) => stand.base)).toEqual([
      { shape: "oval", width: 42, depth: 75 },
    ]);
  });

  it("[add.custom#invalid] each invalid Width shows the message and disables Add", async () => {
    await show();
    await openCustom();
    await userEvent.fill(dialog().getByLabelText("Depth"), "30");

    for (const width of ["0", "12.5", "301", ""]) {
      await userEvent.fill(dialog().getByLabelText("Width"), width);
      await expect.element(dialog().getByText(SIZE_ERROR)).toBeVisible();
      await expect.element(addButton()).toBeDisabled();
    }
    await userEvent.fill(dialog().getByLabelText("Width"), "40");
    await expect.element(dialog().getByText(SIZE_ERROR)).not.toBeInTheDocument();
    await expect.element(addButton()).toBeEnabled();
    expect(bridge().commandCount()).toBe(0);
  });

  it("[add.custom#cancel] Cancel and Escape close the dialog without a command", async () => {
    await show();
    await openCustom();
    await userEvent.fill(dialog().getByLabelText("Width"), "40");
    await userEvent.fill(dialog().getByLabelText("Depth"), "30");

    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openCustom();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands).toHaveLength(createNewGame().stands.length);
  });
});
