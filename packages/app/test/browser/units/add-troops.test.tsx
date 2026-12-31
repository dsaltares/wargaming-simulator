import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { campArtUrl } from "#/logic/triumph/camps.ts";
import { troopArtUrl } from "#/logic/triumph/troops.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { storedUnits } from "#test/browser/units-helpers.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;
const STANDS_ERROR = "Enter a whole number from 1 to 24.";
const NO_ROOM = "No free space on the table for this unit.";
const CENTRE_OF_VIEW = "Its stands go at the centre of the view.";
const WIDTH_ERROR = "Enter a width from 4 to 16 MU.";
const DEPTH_ERROR = "Enter a depth from 1 to 4 MU.";
const PLAYER_1_RED = "rgb(214, 69, 69)";
const PLAYER_2_BLUE = "rgb(61, 111, 214)";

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
  "Camps",
  "Camp",
  "Fortified Camp",
  "Pack Trains (camels)",
  "Pack Trains (donkeys)",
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

  async function typeIn(label: string, text: string) {
    await userEvent.clear(field(label));
    if (text !== "") {
      await userEvent.type(field(label), text);
    }
  }

  const typeStands = (count: string) => typeIn("Stands", count);

  async function choosePlayer(name: string) {
    await userEvent.click(field("Player"));
    await userEvent.click(page.getByRole("option", { name, exact: true }));
    await expect.element(field("Player")).toHaveTextContent(name);
  }

  it("[pack.add-unit#fields] shows Player 1, Troop type Archers, Stands 1 and the general unchecked, and no unit fields", async () => {
    await showTriumph();

    const labels = dialog().element().querySelectorAll('[data-slot="label"]');
    expect([...labels].map((label) => label.textContent)[0]).toBe("Player");
    await expect.element(field("Player")).toHaveTextContent("Player 1");

    await expect.element(field("Troop type")).toHaveTextContent("Archers");
    await expect.element(field("Stands")).toHaveValue("1");
    await expect.element(general()).not.toBeChecked();
    for (const label of ["Name", "Base", "Files", "Chain", "Spread", "Width", "Depth"]) {
      await expect.element(field(label)).not.toBeInTheDocument();
    }
    await expect.element(dialog().getByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("[pack.add-unit#fields] offers the 26 types under the four group headings, then the 4 camps under Camps", async () => {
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
    expect(getComputedStyle(preview().element()).backgroundColor).toBe(PLAYER_1_RED);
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

  it("[camp.fields#swap] a camp shows Width and Depth in place of Stands, which keeps its text", async () => {
    await showTriumph();
    await typeStands("30");
    await chooseType("Fortified Camp");

    await expect.element(field("Width")).toHaveValue("4.0");
    await expect.element(field("Depth")).toHaveValue("2.0");
    await expect.element(field("Stands")).not.toBeInTheDocument();
    await expect.element(general()).not.toBeInTheDocument();
    await expect.element(addButton()).toBeEnabled();

    await chooseType("Spear");
    await expect.element(field("Stands")).toHaveValue("30");
    await expect.element(dialog().getByText(STANDS_ERROR)).toBeVisible();
    await expect.element(field("Width")).not.toBeInTheDocument();
    await expect.element(field("Depth")).not.toBeInTheDocument();
    await expect.element(addButton()).toBeDisabled();
  });

  it("[camp.fields#ranges] widths and depths out of range show their messages and disable Add", async () => {
    await showTriumph();
    await chooseType("Camp");

    for (const width of ["3.9", "16.1", "5.25"]) {
      await typeIn("Width", width);
      await expect.element(dialog().getByText(WIDTH_ERROR)).toBeVisible();
      await expect.element(addButton()).toBeDisabled();
    }
    await typeIn("Width", "16");
    await expect.element(dialog().getByText(WIDTH_ERROR)).not.toBeInTheDocument();
    await expect.element(addButton()).toBeEnabled();
    for (const depth of ["0.9", "4.1"]) {
      await typeIn("Depth", depth);
      await expect.element(dialog().getByText(DEPTH_ERROR)).toBeVisible();
      await expect.element(addButton()).toBeDisabled();
    }
    await typeIn("Depth", "1");
    await expect.element(dialog().getByText(DEPTH_ERROR)).not.toBeInTheDocument();
    await expect.element(addButton()).toBeEnabled();
  });

  it("[camp.add#sized] Add puts one 7.5 × 2 MU Fortified Camp at the focus in one paste, selected", async () => {
    await showTriumph();
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 0, y: -300 } });
    await chooseType("Fortified Camp");
    await typeIn("Width", "7.5");
    await typeIn("Depth", "2");
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("table.paste");
    const { units, stands } = store.getState();
    expect(units).toMatchObject([
      { name: "Fortified Camp", formation: { type: "skirmish", chain: 25, spread: 229 } },
    ]);
    expect(stands).toEqual([
      {
        id: expect.stringMatching(NEW_ID),
        base: { shape: "rect", width: 150, depth: 40 },
        position: { x: 0, y: -300 },
        facing: 0,
        camp: "fortified-camp",
      },
    ]);
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [units[0]?.id] });
  });

  it("[camp.add-place#no-room] a full table shows the message and applies no command", async () => {
    const game = newGameFor(PACKS.triumph, nanoid);
    const filler = standAt("stand-A-0000000000000", { shape: "rect", width: 960, depth: 640 }, 0);
    await showTriumph({
      ...game,
      stands: [filler],
      units: [unitOf("unit-A-00000000000000", [filler.id], undefined, "Filler")],
    });
    await chooseType("Camp");
    await userEvent.click(addButton());

    await expect.element(page.getByText(NO_ROOM)).toBeVisible();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().units).toHaveLength(1);
  });

  it("[troop.preview#player] the colour behind the art follows Player", async () => {
    await showTriumph();
    expect(getComputedStyle(preview().element()).backgroundColor).toBe(PLAYER_1_RED);

    await choosePlayer("Player 2");

    expect(getComputedStyle(preview().element()).backgroundColor).toBe(PLAYER_2_BLUE);
  });

  it("[player.add-field#triumph] 3 Spear for Player 2, then a Camp with Player left as it is, are all Player 2's", async () => {
    await showTriumph();
    await choosePlayer("Player 2");
    await chooseType("Spear");
    await typeStands("3");
    await userEvent.click(addButton());
    await expect.element(dialog()).not.toBeInTheDocument();

    await openDialog();
    await expect.element(field("Player")).toHaveTextContent("Player 2");
    await chooseType("Camp");
    await userEvent.click(addButton());
    await expect.element(dialog()).not.toBeInTheDocument();

    const { units } = store.getState();
    expect(units.map(({ name, player }) => [name, player])).toEqual([
      ["Spear", 2],
      ["Spear 2", 2],
      ["Spear 3", 2],
      ["Camp", 2],
    ]);
  });

  it("[camp.preview#follows] the preview shows the camp's art, then the general's", async () => {
    await showTriumph();
    await userEvent.click(general());
    await chooseType("Pack Trains (camels)");

    await expect.element(preview()).toHaveAttribute("alt", "Pack Trains (camels)");
    await expect.element(preview()).toHaveAttribute("src", campArtUrl("pack-camels"));
    expect(getComputedStyle(preview().element()).backgroundColor).toBe(PLAYER_1_RED);
    await chooseType("Knights");
    await expect.element(preview()).toHaveAttribute("alt", "Knights, general");
    await expect
      .element(preview())
      .toHaveAttribute("src", troopArtUrl({ type: "knights", general: true }));
  });
  it("[battle.place-troops] while the Deployment card shows, the dialog doesn't say the centre of the view and Add puts the stand in the zone", async () => {
    const battle: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };
    await showTriumph({ ...newGameFor(PACKS.triumph, nanoid), battle });
    await expect.element(dialog().getByText(CENTRE_OF_VIEW)).not.toBeInTheDocument();
    await chooseType("Spear");
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    const [stand] = store.getState().stands;
    expect(stand?.position).toEqual({ x: 0, y: 168 });
    expect(stand?.facing).toBe(1800);
  });

  it("[troop.add-place] without a deployment, the dialog says the stands go at the centre of the view", async () => {
    await showTriumph();
    await expect.element(dialog().getByText(CENTRE_OF_VIEW)).toBeVisible();
  });
});
