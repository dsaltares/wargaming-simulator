import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { MAP_GROUPS, withIds } from "@wargaming/core/table-setup.ts";
import type { Object3D } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SHOW_DEPLOYMENT_STORAGE_KEY } from "#/logic/show-deployment.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, menuItem, openToolbarMenu } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const SHOW = "Show deployment";

function openBattle(): GameState {
  const game = createNewGame();
  const map = MAP_GROUPS[0]?.maps.find((each) => each.id === "tow-open-battle");
  if (map === undefined) {
    throw new Error("No Open Battle map");
  }
  let id = 0;
  const deployment = withIds(map.layout(game.table), () => `zone-${id++}`.padEnd(21, "0"));
  return { ...game, deployment };
}

async function show(game: GameState) {
  const app = await render(<App store={createAppStore(game)} />);
  await mountedCamera();
  return app;
}

/** Whether "Show deployment" is checked; closes the menus after reading it. */
async function showChecked(): Promise<boolean> {
  const table = await openToolbarMenu(page, "Game", "Table");
  const checked = menuItem(table, SHOW).getAttribute("aria-checked") === "true";
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return checked;
}

function shown(object: Object3D): boolean {
  for (let at: Object3D | null = object; at !== null; at = at.parent) {
    if (!at.visible) {
      return false;
    }
  }
  return true;
}

/** Every `deploy-` object in the scene, by name, and whether it is drawn. */
function deployObjects(): { name: string; shown: boolean }[] {
  const found: { name: string; shown: boolean }[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith("deploy-")) {
      found.push({ name: object.name, shown: shown(object) });
    }
  });
  return found;
}

const zoneObjects = () => deployObjects().filter(({ name }) => name.startsWith("deploy-zone:"));

describe("Show deployment", () => {
  it("[deploy.show#toggle] hides every deploy- object, saves false and stays unchecked on reload", async () => {
    await resetTheme();
    const game = openBattle();
    const first = await show(game);
    await expect.poll(() => zoneObjects().length).toBe(2);
    expect(deployObjects().every((object) => object.shown)).toBe(true);
    expect(await showChecked()).toBe(true);

    await chooseToolbarItem(page, "Game", "Table", SHOW);

    await expect.poll(() => deployObjects().some((object) => object.shown)).toBe(false);
    expect(deployObjects().length).toBeGreaterThan(2);
    expect(localStorage.getItem(SHOW_DEPLOYMENT_STORAGE_KEY)).toBe("false");
    await first.unmount();
    await show(game);
    expect(await showChecked()).toBe(false);
  });

  it("[deploy.show#apply] applying The Old World's Mountain Pass checks it and shows both zones", async () => {
    await resetTheme();
    localStorage.setItem(SHOW_DEPLOYMENT_STORAGE_KEY, "false");
    await show(createNewGame());
    expect(await showChecked()).toBe(false);
    await chooseToolbarItem(page, "Game", "Table", "Setup…");
    const dialog = page.getByRole("dialog", { name: "Table setup" });
    await userEvent.click(dialog.getByLabelText("Deployment", { exact: true }));
    await userEvent.click(
      page
        .getByRole("group", { name: "The Old World" })
        .getByRole("option", { name: "Mountain Pass", exact: true }),
    );

    await userEvent.click(dialog.getByRole("button", { name: "Apply", exact: true }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(await showChecked()).toBe(true);
    await expect.poll(() => zoneObjects().map((zone) => zone.shown)).toEqual([true, true]);
  });
});
