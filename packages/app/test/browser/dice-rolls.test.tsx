import type { Die } from "@wargaming/core/model/dice.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { RandomSource } from "#/logic/dice-draw.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const panel = () => page.getByRole("complementary", { name: "Dice" });
const panelButton = (name: string) => panel().getByRole("button", { name, exact: true });
const latestRoll = () => panel().getByRole("region", { name: "Latest roll" });
const faceRow = (name: string) => latestRoll().getByRole("list", { name: `${name} faces` });
const logLines = () =>
  panel()
    .getByRole("list", { name: "Roll log" })
    .getByRole("listitem")
    .elements()
    .map((item) => item.textContent);

const d6s = (...faces: number[]): Die[] => faces.map((face) => ({ kind: "d6", face }));

async function showPanel(random: RandomSource = () => 0): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(createNewGame());
  await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
  await userEvent.click(
    page.getByRole("toolbar").getByRole("button", { name: "Dice", exact: true }),
  );
  await expect.element(panel()).toBeVisible();
  return store;
}

function roll(store: AppStore, dice: Die[], target: number | null): void {
  expect(store.dispatch({ type: "dice.roll", args: { dice, target, seed: 7 } }).ok).toBe(true);
}

/** The game of `dice.log#lines`. */
function rollThree(store: AppStore): void {
  roll(store, d6s(2, 5), 4);
  expect(
    store.dispatch({ type: "dice.reroll", args: { which: "failed", faces: [6], seed: 3 } }).ok,
  ).toBe(true);
  roll(store, [{ kind: "artillery", face: 4 }], null);
}

describe("the latest roll", () => {
  it("[dice.result#counts] shows the roll's log line and a row of face counts for D6s and D3s", async () => {
    const store = await showPanel();
    roll(store, [...d6s(1, 2, 3, 4, 5, 6, 6, 4, 2, 1), { kind: "d3", face: 3 }], 4);

    await expect
      .element(latestRoll().getByText(/^1\. Roll:/))
      .toHaveTextContent("1. Roll: 10 D6, 1 D3 · 4+: 5 successes · total 36");
    const cells = (name: string) =>
      faceRow(name)
        .getByRole("listitem")
        .elements()
        .map((item) => item.textContent);
    expect(cells("D6")).toEqual(["1s 2", "2s 2", "3s 1", "4s 2", "5s 1", "6s 2"]);
    expect(cells("D3")).toEqual(["1s 0", "2s 1", "3s 0"]);
  });

  it("[dice.result#none] an undone roll leaves No rolls yet and no face counts", async () => {
    const store = await showPanel();
    roll(store, d6s(3), null);
    await expect.element(faceRow("D6")).toBeVisible();

    store.undo();

    await expect.element(latestRoll()).toHaveTextContent("No rolls yet");
    expect(faceRow("D6").query()).toBeNull();
    expect(faceRow("D3").query()).toBeNull();
  });
});

describe("the reroll buttons", () => {
  it("[dice.rerolls#enabled] all three are disabled on a new game; with 4 and 5 at 4+ only Reroll failed is", async () => {
    const store = await showPanel();
    for (const name of ["Reroll failed", "Reroll successes", "Roll again"]) {
      await expect.element(panelButton(name)).toBeDisabled();
    }

    roll(store, d6s(4, 5), 4);

    await expect.element(panelButton("Reroll failed")).toBeDisabled();
    await expect.element(panelButton("Reroll successes")).toBeEnabled();
    await expect.element(panelButton("Roll again")).toBeEnabled();
  });

  it("[dice.rerolls#failed] Reroll failed draws new faces for the failed D6s", async () => {
    const store = await showPanel(() => 4);
    roll(store, d6s(1, 4, 2, 6), 4);

    await userEvent.click(panelButton("Reroll failed"));

    expect(store.getState().rolls.at(-1)?.dice).toEqual(d6s(5, 4, 5, 6));
    await expect
      .element(latestRoll().getByText(/^2\. /))
      .toHaveTextContent("2. Reroll failed (2): 4 D6 · 4+: 4 successes · total 20");
  });

  it("[dice.rerolls#again] Roll again rolls the latest roll's kinds and target, leaving the controls", async () => {
    const store = await showPanel(() => 0);
    roll(store, [...d6s(2, 6), { kind: "scatter", face: 1, heading: 0 }], 3);

    await userEvent.click(panelButton("Roll again"));

    expect(bridge().commandCount()).toBe(2);
    const last = store.getHistory().commands.at(-1);
    expect(last).toEqual({
      type: "dice.roll",
      args: {
        dice: [
          { kind: "d6", face: 1 },
          { kind: "d6", face: 1 },
          { kind: "scatter", face: 1, heading: 0 },
        ],
        target: 3,
        seed: 0,
      },
    });
    expect(bridge().getDiceControls()).toEqual({
      counts: { d6: 1, d3: 0, artillery: 0, scatter: 0 },
      target: null,
    });
  });
});

describe("the roll log", () => {
  it("[dice.log#lines] lists every roll newest first, numbered from the oldest", async () => {
    const store = await showPanel();
    rollThree(store);

    await expect
      .poll(logLines)
      .toEqual([
        "3. Roll: 1 Artillery · Artillery 8",
        "2. Reroll failed (1): 2 D6 · 4+: 2 successes · total 11",
        "1. Roll: 2 D6 · 4+: 1 success · total 7",
      ]);
  });

  it("[dice.log#undo] undo and redo move the log's top line", async () => {
    const store = await showPanel();
    rollThree(store);
    await expect.poll(() => logLines()[0]).toBe("3. Roll: 1 Artillery · Artillery 8");

    store.undo();
    await expect
      .poll(() => logLines()[0])
      .toBe("2. Reroll failed (1): 2 D6 · 4+: 2 successes · total 11");

    store.redo();
    await expect.poll(() => logLines()[0]).toBe("3. Roll: 1 Artillery · Artillery 8");
  });
});
