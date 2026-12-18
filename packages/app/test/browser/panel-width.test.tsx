import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const panel = (name: string) => page.getByRole("complementary", { name });

async function show(width: number): Promise<void> {
  await page.viewport(width, 800);
  await resetTheme();
  await render(<App store={createAppStore(createNewGame())} />);
}

function openPanels(): { dice: boolean; tokens: boolean } {
  return {
    dice: panel("Dice").query() !== null,
    tokens: panel("Tokens").query() !== null,
  };
}

describe("one panel at a time in a narrow window", () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[token.panel-narrow#swap] at 800 px Dice closes Tokens, then Tokens closes Dice", async () => {
    await show(800);
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(panel("Tokens")).toBeVisible();

    await userEvent.click(toolbarButton("Dice"));
    await expect.element(panel("Dice")).toBeVisible();
    await expect.poll(openPanels).toEqual({ dice: true, tokens: false });

    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(panel("Tokens")).toBeVisible();
    await expect.poll(openPanels).toEqual({ dice: false, tokens: true });
  });

  it("[token.panel-narrow#resize] narrowing from 960 to 959 px with both open closes Tokens", async () => {
    await show(960);
    await userEvent.click(toolbarButton("Tokens"));
    await userEvent.click(toolbarButton("Dice"));
    await expect.poll(openPanels).toEqual({ dice: true, tokens: true });

    await page.viewport(959, 800);

    await expect.poll(openPanels).toEqual({ dice: true, tokens: false });
  });
});
