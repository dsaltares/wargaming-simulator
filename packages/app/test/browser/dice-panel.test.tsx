import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { DicePanel } from "#/shell/dice-panel.tsx";
import { resetTheme } from "./theme-helpers.tsx";

const KINDS = ["D6", "D3", "Artillery", "Scatter"];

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
const panelButton = (name: string) => panel().getByRole("button", { name, exact: true });
const viewSize = () => {
  const { width, height } = page
    .getByRole("main", { name: "3D view" })
    .element()
    .getBoundingClientRect();
  return { width, height };
};

async function show(random: RandomSource = () => 0): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(createNewGame());
  await render(<App store={store} random={random} />);
  return store;
}

async function openPanel(): Promise<void> {
  await userEvent.click(toolbarButton("Dice"));
  await expect.element(panel()).toBeVisible();
}

async function clickTimes(name: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await userEvent.click(panelButton(name));
  }
}

function moreDisabled(): boolean[] {
  return KINDS.map((kind) => panelButton(`More ${kind}`).element().hasAttribute("disabled"));
}

describe("the dice panel", () => {
  it("[dice.panel#toggle] Dice opens a 320 px panel on the right and closes it, applying nothing", async () => {
    await show();
    await expect.element(toolbarButton("Dice")).toHaveAttribute("aria-pressed", "false");
    expect(panel().query()).toBeNull();
    expect(viewSize()).toEqual({ width: 1280, height: 752 });

    await openPanel();
    await expect.element(toolbarButton("Dice")).toHaveAttribute("aria-pressed", "true");
    const { width, right, top, bottom } = panel().element().getBoundingClientRect();
    expect({ width, right, top, bottom }).toEqual({
      width: 320,
      right: 1280,
      top: 48,
      bottom: 800,
    });
    expect(viewSize()).toEqual({ width: 1280, height: 752 });

    await userEvent.click(toolbarButton("Dice"));
    await expect.element(toolbarButton("Dice")).toHaveAttribute("aria-pressed", "false");
    expect(panel().query()).toBeNull();
    expect(viewSize()).toEqual({ width: 1280, height: 752 });
    expect(bridge().commandCount()).toBe(0);
  });

  it("[dice.controls#roll] three D6s and a Scatter die at 5+ roll as one dice.roll, and roll again in measure mode", async () => {
    const store = await show(() => 2);
    await openPanel();
    await userEvent.click(panelButton("Fewer D6"));
    await expect.element(panel().getByRole("status", { name: "D6" })).toHaveTextContent("0");
    await expect.element(panelButton("Roll")).toBeDisabled();

    await clickTimes("More D6", 3);
    await clickTimes("More Scatter", 1);
    await userEvent.click(panel().getByRole("radio", { name: "5+" }));
    await userEvent.click(panelButton("Roll"));

    expect(bridge().commandCount()).toBe(1);
    const commands = store.getHistory().commands;
    expect(commands).toEqual([
      {
        type: "dice.roll",
        args: {
          dice: [
            { kind: "d6", face: 3 },
            { kind: "d6", face: 3 },
            { kind: "d6", face: 3 },
            { kind: "scatter", face: 3, heading: 2 },
          ],
          target: 5,
          seed: 2,
        },
      },
    ]);

    await userEvent.click(toolbarButton("Ruler"));
    await expect.element(toolbarButton("Dice")).toBeEnabled();
    await userEvent.click(panelButton("Roll"));
    expect(bridge().commandCount()).toBe(2);
    expect(bridge().lastCommandType()).toBe("dice.roll");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });

  it("[dice.controls#cap] at 50 dice every More is disabled, and Fewer D6 enables them", async () => {
    const dice = createDiceStore();
    for (let i = 0; i < 48; i += 1) {
      dice.dispatch({ type: "more", kind: "d6" });
    }
    const store = createAppStore(createNewGame());
    await render(
      <DicePanel store={store} dice={dice} camera={createCameraStore()} random={() => 0} />,
    );
    await expect.element(panel().getByRole("status", { name: "D6" })).toHaveTextContent("49");
    expect(moreDisabled()).toEqual([false, false, false, false]);

    await userEvent.click(panelButton("More Artillery"));
    expect(dice.getState().controls.counts).toEqual({ d6: 49, d3: 0, artillery: 1, scatter: 0 });
    await expect.poll(moreDisabled).toEqual([true, true, true, true]);

    await userEvent.click(panelButton("Fewer D6"));
    await expect.poll(moreDisabled).toEqual([false, false, false, false]);
  });

  it("[dice.panel#toggle] closing the panel keeps the counts and target", async () => {
    await show();
    await openPanel();
    await userEvent.click(panelButton("More D3"));
    await userEvent.click(panel().getByRole("radio", { name: "4+" }));
    await userEvent.click(toolbarButton("Dice"));
    await openPanel();

    expect(bridge().getDiceControls()).toEqual({
      counts: { d6: 1, d3: 1, artillery: 0, scatter: 0 },
      target: 4,
    });
    await expect.element(panel().getByRole("radio", { name: "4+" })).toBeChecked();
  });
});
