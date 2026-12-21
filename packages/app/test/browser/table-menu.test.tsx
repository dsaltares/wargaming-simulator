import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  menuOutline,
  openToolbarMenu,
} from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
/** Each mat item's name and whether it is marked. */
function matItems() {
  return page
    .getByRole("menu", { name: "Table", exact: true })
    .getByRole("menuitemradio")
    .elements()
    .map((item) => ({
      name: item.textContent?.trim(),
      marked: item.getAttribute("aria-checked") === "true",
    }));
}

const markedMats = () => matItems().flatMap(({ name, marked }) => (marked ? [name] : []));

describe("the Table menu", () => {
  let store: AppStore;

  async function show() {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} />);
    await mountedCamera();
  }

  function openTable() {
    return openToolbarMenu(page, "Game", "Table");
  }

  async function choose(name: string) {
    await chooseToolbarItem(page, "Game", "Table", name);
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  }

  it("[mat.catalog#list] the mat items read Grass to Volcanic under Mat", async () => {
    await show();

    const table = await openTable();

    await expect.element(table.getByText("Mat", { exact: true })).toBeVisible();
    expect(matItems().map(({ name }) => name)).toEqual([
      "Grass",
      "Grass and dirt",
      "Forest floor",
      "Wasteland",
      "Desert",
      "Snow",
      "Volcanic",
    ]);
  });

  it("[mat.menu#marked] the Game menu's Table submenu marks only Grass in a new game", async () => {
    await show();

    await openTable();

    expect(markedMats()).toEqual(["Grass"]);
  });

  it("[mat.menu#follows-state] after choosing Desert and undoing, only Grass is marked", async () => {
    await show();
    await choose("Desert");
    await openTable();
    expect(markedMats()).toEqual(["Desert"]);
    await userEvent.keyboard("{Escape}");

    store.undo();
    await openTable();

    expect(markedMats()).toEqual(["Grass"]);
  });

  it("[mat.choose#desert] choosing Desert applies one table.set-mat, undone and redone", async () => {
    await show();

    await choose("Desert");

    const { commands, step } = bridge().getHistory();
    expect({ commands, step }).toEqual({
      commands: [{ type: "table.set-mat", args: { mat: "desert" } }],
      step: 1,
    });
    expect(bridge().getState().table.mat).toBe("desert");
    await userEvent.click(toolbarButton("Undo"));
    expect(bridge().getState().table.mat).toBe("grass");
    await userEvent.click(toolbarButton("Redo"));
    expect(bridge().getState().table.mat).toBe("desert");
  });

  it("[mat.choose#same] choosing Grass in a new game applies nothing", async () => {
    await show();
    const before = bridge().getHistory();

    await choose("Grass");

    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getHistory()).toEqual(before);
  });

  it("[mat.menu] the submenu works in measure mode", async () => {
    await show();
    await userEvent.click(toolbarButton("Ruler"));
    await expect.element(toolbarButton("Ruler")).toHaveAttribute("aria-pressed", "true");

    const game = await openToolbarMenu(page, "Game");
    expect(menuItem(game, "Table").getAttribute("aria-disabled")).toBeNull();
    await userEvent.keyboard("{Escape}");
    await choose("Snow");

    expect(bridge().getState().table.mat).toBe("snow");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });

  it("[mat.menu#setup-items] in measure mode it reads Setup…, Mat and its mats, then Show deployment checked, all enabled", async () => {
    await show();
    await userEvent.click(toolbarButton("Ruler"));
    await expect.element(toolbarButton("Ruler")).toHaveAttribute("aria-pressed", "true");

    const table = await openTable();

    expect(menuOutline(table)).toEqual([
      { item: "Setup…" },
      { heading: "Mat" },
      { item: "Grass" },
      { item: "Grass and dirt" },
      { item: "Forest floor" },
      { item: "Wasteland" },
      { item: "Desert" },
      { item: "Snow" },
      { item: "Volcanic" },
      { item: "Show deployment" },
    ]);
    expect(menuItem(table, "Show deployment").getAttribute("aria-checked")).toBe("true");
    const items = [...table.element().querySelectorAll('[role^="menuitem"]')];
    expect(items.filter(isDisabled)).toEqual([]);
  });
});
