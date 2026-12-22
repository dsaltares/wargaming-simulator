import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { troopArtUrl } from "#/logic/triumph/troops.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { storedUnits } from "./units-helpers.ts";
import { mountedCamera } from "./view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;
const STANDS_ERROR = "Enter a whole number from 1 to 24.";
const NO_ROOM = "No free space on the table for this unit.";

const TROOP_MENU = [
  "Open order foot",
  "Archers",
  "Bow Levy",
  "Light Foot",
  "Light Spear",
  "Rabble",
  "Raiders",
  "Skirmishers",
  "Warband",
  "Close order foot",
  "Artillery",
  "Elite Foot",
  "Heavy Foot",
  "Horde",
  "Pavisiers",
  "Pike",
  "Spear",
  "War Wagons",
  "Warriors",
  "Open order mounted",
  "Bad Horse",
  "Battle Taxi",
  "Chariots",
  "Elite Cavalry",
  "Horse Bow",
  "Javelin Cavalry",
  "Knights",
  "Close order mounted",
  "Cataphracts",
  "Elephants",
];

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const dialog = () => page.getByRole("dialog", { name: "Add unit" });
const field = (label: string) => dialog().getByLabelText(label);
const addButton = () => dialog().getByRole("button", { name: "Add", exact: true });
const general = () => dialog().getByRole("checkbox", { name: "First stand is the general" });
const preview = () => dialog().getByRole("img");

describe("the Add unit dialog in Triumph!", () => {
  let store: AppStore;

  async function showTriumph(game: GameState = newGameFor(PACKS.triumph, nanoid)) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={storedUnits(store)} />);
    await mountedCamera();
    await openDialog();
  }

  async function openDialog() {
    await chooseToolbarItem(page, "Add", "Add unit");
    await expect.element(dialog()).toBeVisible();
  }

  async function chooseType(name: string) {
    await userEvent.click(field("Troop type"));
    await userEvent.click(page.getByRole("menuitem", { name, exact: true }));
  }

  async function typeStands(count: string) {
    await userEvent.clear(field("Stands"));
    if (count !== "") {
      await userEvent.type(field("Stands"), count);
    }
  }

  it("[pack.add-unit#fields] shows Troop type Archers, Stands 1 and the general unchecked, and no unit fields", async () => {
    await showTriumph();

    await expect.element(field("Troop type")).toHaveTextContent("Archers");
    await expect.element(field("Stands")).toHaveValue("1");
    await expect.element(general()).not.toBeChecked();
    for (const label of ["Name", "Base", "Files", "Chain", "Spread"]) {
      await expect.element(field(label)).not.toBeInTheDocument();
    }
    await expect.element(dialog().getByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("[pack.add-unit#fields] offers the 26 types in order under the four group headings", async () => {
    await showTriumph();
    await userEvent.click(field("Troop type"));

    const menu = page.getByRole("menu");
    await expect.element(menu).toBeVisible();
    const entries = menu
      .element()
      .querySelectorAll('[data-slot="dropdown-menu-label"], [role="menuitem"]');
    expect([...entries].map((entry) => entry.textContent)).toEqual(TROOP_MENU);
  });

  it("[pack.add-unit#add] Add puts one Knights stand at the focus in one paste, selected", async () => {
    await showTriumph();
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 0, y: -200 } });
    await chooseType("Knights");
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("table.paste");
    const { units, stands } = store.getState();
    expect(units).toMatchObject([
      { name: "Knights", formation: { type: "skirmish", chain: 25, spread: 229 } },
    ]);
    expect(stands).toEqual([
      {
        id: expect.stringMatching(NEW_ID),
        base: { shape: "rect", width: 40, depth: 30 },
        position: { x: 0, y: -200 },
        facing: 0,
        troop: { type: "knights" },
      },
    ]);
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [units[0]?.id] });
  });

  it("[pack.add-unit#stands-range] 0, 25 and 1.5 show the message and disable Add; 24 doesn't", async () => {
    await showTriumph();

    for (const count of ["0", "25", "1.5"]) {
      await typeStands(count);
      await expect.element(dialog().getByText(STANDS_ERROR)).toBeVisible();
      await expect.element(addButton()).toBeDisabled();
    }
    await typeStands("24");
    await expect.element(dialog().getByText(STANDS_ERROR)).not.toBeInTheDocument();
    await expect.element(addButton()).toBeEnabled();
  });

  it("[pack.add-unit#cancel] Cancel, then Escape, close the dialog and apply nothing", async () => {
    await showTriumph();
    await typeStands("3");
    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openDialog();
    await expect.element(field("Stands")).toHaveValue("1");
    await typeStands("3");
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().units).toEqual([]);
  });

  it("[troop.preview#follows] the preview follows Troop type and the general checkbox", async () => {
    await showTriumph();

    await expect.element(preview()).toHaveAttribute("alt", "Archers");
    await expect.element(preview()).toHaveAttribute("src", troopArtUrl({ type: "archers" }));
    await chooseType("Knights");
    await expect.element(preview()).toHaveAttribute("alt", "Knights");
    await expect.element(preview()).toHaveAttribute("src", troopArtUrl({ type: "knights" }));
    await userEvent.click(general());
    await expect.element(preview()).toHaveAttribute("alt", "Knights, general");
    await expect
      .element(preview())
      .toHaveAttribute("src", troopArtUrl({ type: "knights", general: true }));
    expect(getComputedStyle(preview().element()).backgroundColor).toBe("rgb(138, 143, 152)");
  });

  it("[troop.add#row] four Spear with the general are added in one paste, all selected", async () => {
    await showTriumph();
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 0, y: -200 } });
    await chooseType("Spear");
    await typeStands("4");
    await userEvent.click(general());
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("table.paste");
    const { units, stands } = store.getState();
    expect(units.map(({ name }) => name)).toEqual(["Spear", "Spear 2", "Spear 3", "Spear 4"]);
    expect(stands.map(({ troop }) => troop)).toEqual([
      { type: "spear", general: true },
      { type: "spear" },
      { type: "spear" },
      { type: "spear" },
    ]);
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: units.map(({ id }) => id) });
  });

  it("[troop.add-place#no-room] a full table shows the message and applies no command", async () => {
    const game = newGameFor(PACKS.triumph, nanoid);
    const filler = standAt("stand-A-0000000000000", { shape: "rect", width: 960, depth: 640 }, 0);
    await showTriumph({
      ...game,
      stands: [filler],
      units: [unitOf("unit-A-00000000000000", [filler.id], undefined, "Filler")],
    });
    await userEvent.click(addButton());

    await expect.element(page.getByText(NO_ROOM)).toBeVisible();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().units).toHaveLength(1);
  });
});
