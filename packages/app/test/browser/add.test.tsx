import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standsOverlap } from "@wargaming/core/model/overlap.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera, selectedStands } from "./view-helpers.ts";

const PRESETS: readonly [string, Base][] = [
  ["Square 20 mm", { shape: "rect", width: 20, depth: 20 }],
  ["Square 25 mm", { shape: "rect", width: 25, depth: 25 }],
  ["Square 40 mm", { shape: "rect", width: 40, depth: 40 }],
  ["Square 50 mm", { shape: "rect", width: 50, depth: 50 }],
  ["Rect 25 × 50 mm", { shape: "rect", width: 25, depth: 50 }],
  ["Rect 40 × 15 mm", { shape: "rect", width: 40, depth: 15 }],
  ["Rect 40 × 20 mm", { shape: "rect", width: 40, depth: 20 }],
  ["Rect 40 × 30 mm", { shape: "rect", width: 40, depth: 30 }],
  ["Round 25 mm", { shape: "round", diameter: 25 }],
  ["Round 32 mm", { shape: "round", diameter: 32 }],
  ["Round 40 mm", { shape: "round", diameter: 40 }],
  ["Round 50 mm", { shape: "round", diameter: 50 }],
  ["Round 60 mm", { shape: "round", diameter: 60 }],
  ["Oval 60 × 35 mm", { shape: "oval", width: 35, depth: 60 }],
  ["Oval 75 × 42 mm", { shape: "oval", width: 42, depth: 75 }],
  ["Oval 90 × 52 mm", { shape: "oval", width: 52, depth: 90 }],
  ["Oval 105 × 70 mm", { shape: "oval", width: 70, depth: 105 }],
];

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

function focusOn(x: number, y: number) {
  bridge().setCamera({ ...bridge().getCamera(), focus: { x, y } });
}

async function choosePreset(label: string) {
  await userEvent.click(page.getByRole("button", { name: "Add stand" }));
  await userEvent.click(page.getByRole("menuitem", { name: label, exact: true }));
}

function addedStands(before: GameState, after: GameState): Stand[] {
  const known = new Set(before.stands.map(({ id }) => id));
  return after.stands.filter(({ id }) => !known.has(id));
}

describe("adding stands", () => {
  let store: AppStore;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    await mountedCamera();
  }

  it("[add.menu#presets] lists the presets in order, each adding its base", async () => {
    await show(createNewGame());
    await userEvent.click(page.getByRole("button", { name: "Add stand" }));

    const items = page.getByRole("menuitem").elements();
    expect(items.map((item) => item.textContent)).toEqual([
      ...PRESETS.map(([label]) => label),
      "Custom…",
    ]);
    await userEvent.keyboard("{Escape}");

    for (const [label, base] of PRESETS) {
      const before = store.getState();
      await choosePreset(label);
      expect(addedStands(before, store.getState()).map((stand) => stand.base)).toEqual([base]);
    }
  });

  it("[add.place#focus] adds the stand at the focus rounded to whole mm, selected alone", async () => {
    await show(createNewGame());
    const before = store.getState();
    focusOn(300.4, 199.6);

    await choosePreset("Round 32 mm");

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.add");
    const [added] = addedStands(before, store.getState());
    expect(added).toMatchObject({
      base: { shape: "round", diameter: 32 },
      position: { x: 300, y: 200 },
      facing: 0,
    });
    expect(added?.id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(selectedStands()).toEqual([added?.id]);
    expect(store.getState().units.at(-1)).toEqual({
      id: expect.stringMatching(/^[A-Za-z0-9_-]{21}$/),
      name: "Unit 2",
      formation: { type: "skirmish", chain: 25, spread: 229 },
      standIds: [added?.id],
    });
  });

  it("[add.place#nearest] puts the stand beside a taken focus without overlapping", async () => {
    await show(createNewGame());
    const before = store.getState();
    const first = before.stands[0];
    focusOn(0, 0);

    await choosePreset("Square 25 mm");

    const [added] = addedStands(before, store.getState());
    if (added === undefined || first === undefined) {
      throw new Error("No stand added");
    }
    const distance = Math.hypot(added.position.x, added.position.y);
    expect(distance).toBeGreaterThanOrEqual(25);
    expect(distance).toBeLessThanOrEqual(30);
    expect(standsOverlap(added, first)).toBe(false);
  });

  it("[add.place#full] a full table shows the message and applies no command", async () => {
    await show(
      tableWith(standAt("stand-A-0000000000000", { shape: "rect", width: 1829, depth: 1219 }, 0)),
    );

    await choosePreset("Round 25 mm");

    await expect
      .element(page.getByText("No free space on the table for this stand."))
      .toBeVisible();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands).toHaveLength(1);
  });
});
