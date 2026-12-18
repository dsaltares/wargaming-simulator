import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  drag,
  mountedCamera,
  pixelOf,
  watchContextMenus,
  wheelAt,
} from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const EMPTY_TABLE: TablePoint = { x: 300, y: 0 };

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const panel = () => page.getByRole("complementary", { name: "Dice" });

describe("dismissing the dice panel", () => {
  let store: AppStore;
  let view: Camera;

  async function showNewGame(): Promise<string> {
    await resetTheme();
    store = createAppStore(createNewGame());
    await render(<App store={store} random={() => 0} />);
    view = await mountedCamera();
    const id = store.getState().stands[0]?.id ?? "";
    await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    return id;
  }

  const standAt = (id: string): TablePoint =>
    store.getState().stands.find((stand) => stand.id === id)?.position ?? { x: NaN, y: NaN };

  async function clickAt(point: TablePoint) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
  }

  async function selectUnitOf(standId: string): Promise<readonly string[]> {
    await clickAt(standAt(standId));
    const ids = bridge().getSelection().ids;
    expect(ids).toHaveLength(1);
    return ids;
  }

  async function openPanel() {
    await userEvent.click(toolbarButton("Dice"));
    await expect.element(panel()).toBeVisible();
  }

  async function expectClosed() {
    await expect.element(panel()).not.toBeInTheDocument();
    await expect.element(toolbarButton("Dice")).toHaveAttribute("aria-pressed", "false");
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[dice.panel-dismiss#click] a click on the table only closes the panel; the next deselects", async () => {
    const id = await showNewGame();
    const selected = await selectUnitOf(id);
    await openPanel();

    await clickAt(EMPTY_TABLE);

    await expectClosed();
    expect(bridge().getSelection().ids).toEqual(selected);

    await clickAt(EMPTY_TABLE);

    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[dice.panel-dismiss#drag] a left drag on the stand moves nothing; a following right drag orbits 30°", async () => {
    const id = await showNewGame();
    await openPanel();
    const from = pixelOf(view, standAt(id));
    const to = pixelOf(view, EMPTY_TABLE);
    const yaw = bridge().getCamera().yaw;

    await drag("MouseLeft", from, to.x - from.x, to.y - from.y);

    await expectClosed();
    expect(standAt(id)).toEqual({ x: 0, y: 0 });
    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getCamera().yaw).toBe(yaw);

    await drag("MouseRight", { x: 640, y: 376 }, 100);

    await expect.poll(() => bridge().getCamera().yaw).toBeCloseTo(yaw + 30, 3);
  });

  it("[dice.panel-dismiss#drag] a right press that closes the panel opens no context menu", async () => {
    await showNewGame();
    await openPanel();
    const yaw = bridge().getCamera().yaw;
    const menus = watchContextMenus();

    await drag("MouseRight", { x: 640, y: 376 }, 100);
    menus.stop();

    await expectClosed();
    expect(bridge().getCamera().yaw).toBe(yaw);
    expect(menus.prevented.length).toBeGreaterThan(0);
    expect(menus.prevented.every(Boolean)).toBe(true);
  });

  it("[dice.panel-dismiss#escape] Escape only closes the panel; the next Escape deselects", async () => {
    const id = await showNewGame();
    const selected = await selectUnitOf(id);
    await openPanel();
    (document.activeElement as HTMLElement | null)?.blur();

    await userEvent.keyboard("{Escape}");

    await expectClosed();
    expect(bridge().getSelection().ids).toEqual(selected);

    await userEvent.keyboard("{Escape}");

    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[dice.panel-dismiss#escape] Escape with a menu open is left to the menu", async () => {
    await showNewGame();
    await openPanel();
    await userEvent.click(page.getByRole("button", { name: "Theme" }));
    await expect.element(page.getByRole("menu")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await expect.element(panel()).toBeVisible();
  });

  it("[dice.panel-dismiss#stays] panel buttons, toolbar buttons and the wheel keep the panel open", async () => {
    await showNewGame();
    await openPanel();
    const distance = bridge().getCamera().distance;

    await userEvent.click(panel().getByRole("button", { name: "More D6", exact: true }));
    await userEvent.click(toolbarButton("Ruler"));
    wheelAt({ x: 640, y: 376 }, { deltaY: -100 });

    await expect.element(panel()).toBeVisible();
    expect(bridge().getDiceControls().counts.d6).toBe(2);
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
    await expect.poll(() => bridge().getCamera().distance).toBeLessThan(distance);
  });
});
