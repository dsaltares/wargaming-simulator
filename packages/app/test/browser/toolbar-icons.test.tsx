import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { frames, mountedCamera } from "./view-helpers.ts";

const LABELS = [
  "Game",
  "Undo",
  "Redo",
  "Add",
  "Edit",
  "Ruler",
  "Range",
  "Terrain",
  "Dice",
  "Tokens",
  "Snap",
  "Reset view",
];

const toolbar = () => page.getByRole("toolbar");
const toolbarButton = (name: string) => toolbar().getByRole("button", { name, exact: true });
const tooltipText = () => document.querySelector('[role="tooltip"]')?.textContent ?? null;
// The tooltip's 300 ms open delay runs late while the main thread is busy under load.
const TOOLTIP_WAIT = { timeout: 3000 };

async function show(platform = "Windows"): Promise<void> {
  await resetTheme();
  await render(<App store={createAppStore(createNewGame())} platform={platform} />);
  await mountedCamera();
  await frames(2);
}

/** Rests the pointer on a toolbar button; a disabled one is hovered through its tooltip trigger. */
async function rest(name: string): Promise<void> {
  const button = toolbarButton(name).element();
  const target = button.closest('[data-slot="tooltip-trigger"]') ?? button;
  await userEvent.hover(target);
}

function buttonBoxes(): DOMRect[] {
  return LABELS.map((name) => toolbarButton(name).element().getBoundingClientRect());
}

describe("icon toolbar buttons", () => {
  it("[shell.toolbar-icons#icons] each toolbar button holds an svg and no visible text", async () => {
    await show();

    const buttons = toolbar().getByRole("button").elements();
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(LABELS);
    for (const button of buttons) {
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.textContent?.trim()).toBe("");
    }
    for (const name of LABELS) {
      await expect.element(toolbarButton(name)).toBeVisible();
    }
  });

  it("[shell.toolbar-icons#tooltip] resting on Ruler, then Game, then leaving shows Ruler (M), Game, then nothing", async () => {
    await show();

    await rest("Ruler");
    await expect.poll(tooltipText, TOOLTIP_WAIT).toBe("Ruler (M)");
    await rest("Game");
    await expect.poll(tooltipText, TOOLTIP_WAIT).toBe("Game");
    await userEvent.hover(page.getByRole("main", { name: "3D view" }));
    await expect.poll(tooltipText, TOOLTIP_WAIT).toBeNull();
  });

  it("[shell.toolbar-icons#disabled] the disabled Undo shows Undo (Ctrl+Z)", async () => {
    await show();
    await expect.element(toolbarButton("Undo")).toBeDisabled();

    await rest("Undo");

    await expect.poll(tooltipText, TOOLTIP_WAIT).toBe("Undo (Ctrl+Z)");
  });

  it("[shell.toolbar-icons#mac] on macOS Redo shows Redo (⇧⌘Z)", async () => {
    await show("MacIntel");

    await rest("Redo");

    await expect.poll(tooltipText, TOOLTIP_WAIT).toBe("Redo (⇧⌘Z)");
  });

  it("[shell.toolbar-icons#focus] Shift+Tab from Tokens to Dice shows Dice", async () => {
    await show();
    toolbarButton("Tokens").element().focus();

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");

    await expect.element(toolbarButton("Dice")).toHaveFocus();
    await expect.poll(tooltipText, TOOLTIP_WAIT).toBe("Dice");
  });
});

describe("the toolbar in narrow windows", () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[shell.toolbar-narrow#480] at 480 × 800 every button is in the 48 px row and the view is 480 × 752", async () => {
    await page.viewport(480, 800);
    await show();

    for (const box of buttonBoxes()) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(480);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(48);
    }
    expect(document.documentElement.scrollWidth).toBe(480);
    const view = page.getByRole("main", { name: "3D view" }).element().getBoundingClientRect();
    expect({ width: view.width, height: view.height }).toEqual({ width: 480, height: 752 });
  });

  it("[shell.toolbar-narrow#resize] narrowing 1280 to 600 px keeps every button inside, Reset view at the right edge", async () => {
    await show();

    await page.viewport(600, 800);

    await expect.poll(() => window.innerWidth).toBe(600);
    for (const box of buttonBoxes()) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(600);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(48);
    }
    const reset = toolbarButton("Reset view").element().getBoundingClientRect();
    expect(600 - reset.right).toBeLessThanOrEqual(8);
  });
});
