import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const TRIUMPH_BASES = ["40 × 15 mm", "40 × 20 mm", "40 × 30 mm", "40 × 40 mm"];

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

function unitsStore() {
  let saved: string | null = '"in"';
  return createUnitsStore(() => ({
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  }));
}

const dialog = () => page.getByRole("dialog", { name: "Add unit" });
const field = (label: string) => dialog().getByLabelText(label);

describe("the Add unit dialog in Triumph!", () => {
  let store: AppStore;

  async function showTriumph() {
    await resetTheme();
    store = createAppStore(newGameFor(PACKS.triumph, nanoid));
    await render(<App store={store} units={unitsStore()} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Add", "Add unit");
    await expect.element(dialog()).toBeVisible();
  }

  it("[pack.add-unit#fields] shows Name Unit 1 and Base 40 × 15 mm, and no formation fields", async () => {
    await showTriumph();

    await expect.element(field("Name")).toHaveValue("Unit 1");
    await expect.element(field("Base")).toHaveTextContent("40 × 15 mm");
    for (const label of ["Stands", "Files", "Chain", "Spread"]) {
      await expect.element(field(label)).not.toBeInTheDocument();
    }
    await expect.element(dialog().getByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("[pack.add-unit#fields] offers exactly the four Triumph! bases, with no Custom", async () => {
    await showTriumph();
    await userEvent.click(field("Base"));

    await expect.element(page.getByRole("menuitem").first()).toBeVisible();
    const items = page.getByRole("menuitem").elements();
    expect(items.map((item) => item.textContent)).toEqual(TRIUMPH_BASES);
  });

  it("[pack.add-unit#add] Add puts one 40 × 30 mm skirmish stand at the focus, selected", async () => {
    await showTriumph();
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 0, y: -200 } });
    await userEvent.click(field("Base"));
    await userEvent.click(page.getByRole("menuitem", { name: "40 × 30 mm", exact: true }));
    await userEvent.click(dialog().getByRole("button", { name: "Add", exact: true }));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.add");
    const { units, stands } = store.getState();
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({
      name: "Unit 1",
      formation: { type: "skirmish", chain: 25, spread: 229 },
    });
    expect(stands).toHaveLength(1);
    expect(stands[0]).toMatchObject({
      base: { shape: "rect", width: 40, depth: 30 },
      position: { x: 0, y: -200 },
      facing: 0,
    });
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [units[0]?.id] });
  });
});
