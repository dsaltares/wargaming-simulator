import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { renderApp, resetTheme } from "./theme-helpers.tsx";

describe("app shell", () => {
  it("[shell.toolbar#layout] the toolbar spans the top and the 3D view fills the rest", async () => {
    await resetTheme();
    await renderApp();

    expect(window.innerWidth).toBe(1280);
    expect(window.innerHeight).toBe(800);
    await expect.poll(() => document.title).toBe("Wargaming Simulator");

    const toolbar = page.getByRole("toolbar");
    await expect.element(toolbar.getByRole("button", { name: "Reset view" })).toBeVisible();
    await expect.element(toolbar.getByRole("button", { name: "Theme" })).toBeVisible();

    const bar = toolbar.element().getBoundingClientRect();
    expect({ top: bar.top, left: bar.left, width: bar.width }).toEqual({
      top: 0,
      left: 0,
      width: 1280,
    });

    const view = page.getByRole("main", { name: "3D view" }).element().getBoundingClientRect();
    expect({ top: view.top, left: view.left, width: view.width, bottom: view.bottom }).toEqual({
      top: bar.bottom,
      left: 0,
      width: 1280,
      bottom: 800,
    });
  });

  it("[shell.toolbar#stand-controls] Add unit, Group, Edit unit and Delete sit left of Reset view", async () => {
    await resetTheme();
    await renderApp();

    const toolbar = page.getByRole("toolbar");
    const right = (name: string) =>
      toolbar.getByRole("button", { name, exact: true }).element().getBoundingClientRect().right;
    const resetLeft = toolbar
      .getByRole("button", { name: "Reset view" })
      .element()
      .getBoundingClientRect().left;

    expect(right("Add unit")).toBeLessThan(resetLeft);
    expect(right("Group")).toBeLessThan(resetLeft);
    expect(right("Edit unit")).toBeLessThan(resetLeft);
    expect(right("Delete")).toBeLessThan(resetLeft);
  });

  it("[shell.toolbar#measure-controls] the toolbar's buttons read left to right", async () => {
    await resetTheme();
    await renderApp();

    const buttons = page.getByRole("toolbar").getByRole("button").elements();
    const names = buttons
      .map((button) => ({
        name: button.textContent?.trim(),
        left: button.getBoundingClientRect().left,
      }))
      .sort((a, b) => a.left - b.left)
      .map(({ name }) => name);

    expect(names).toEqual([
      "Game",
      "Table",
      "Select",
      "Add unit",
      "Group",
      "Edit unit",
      "Delete",
      "Ruler",
      "Range",
      "Terrain",
      "Add terrain",
      "Edit terrain",
      "Dice",
      "Tokens",
      "Undo",
      "Redo",
      "Reset view",
      "Units",
      "Theme",
    ]);
  });
});
