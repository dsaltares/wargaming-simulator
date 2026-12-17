import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { THUMBNAIL_SIZE } from "#/logic/terrain-thumbnail.ts";
import type { Units } from "#/logic/units.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const FANTASY = ["wizard-tower", "standing-stones", "ruined-temple", "mushroom-grove", "crystals"];
const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

function unitsStore(units: Units) {
  let saved: string | null = `"${units}"`;
  return createUnitsStore(() => ({
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  }));
}

const dialog = () => page.getByRole("dialog", { name: "Add terrain" });
const tile = (kind: string) => dialog().getByTestId(`terrain-tile:${kind}`);
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

describe("the Add terrain gallery", () => {
  let store: AppStore;
  let applied: unknown[];

  async function show(units: Units = "in", game: GameState = createNewGame()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={unitsStore(units)} />);
    await mountedCamera();
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  function focusOn(x: number, y: number) {
    bridge().setCamera({ ...bridge().getCamera(), focus: { x, y } });
  }

  async function openGallery() {
    await userEvent.click(
      page.getByRole("toolbar").getByRole("button", { name: "Add terrain", exact: true }),
    );
    await expect.element(dialog()).toBeVisible();
  }

  async function addModel(theme: string, kind: string) {
    await openGallery();
    await userEvent.click(dialog().getByRole("tab", { name: theme }));
    await userEvent.click(tile(kind));
  }

  it("[gallery.place#model] the House tile adds a house at the rounded focus, facing 0, the only selected piece", async () => {
    await show();
    focusOn(200.4, -99.6);

    await addModel("Nature", "house");

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
    const [piece] = store.getState().terrain;
    expect(applied[0]).toEqual({ type: "terrain.add", args: { piece } });
    expect(piece).toEqual({
      id: expect.stringMatching(NEW_ID),
      kind: "house",
      position: { x: 200, y: -100 },
      facing: 0,
      size: { type: "model" },
    });
    expect(bridge().getTerrainSelection()).toEqual([piece?.id]);
  });

  it("[gallery.place#off-table] a watchtower added with the focus off the table goes to (914, 609)", async () => {
    await show();
    focusOn(1200, 700);

    await addModel("Medieval", "watchtower");

    await expect.poll(() => store.getState().terrain[0]?.position).toEqual({ x: 914, y: 609 });
  });

  it("[gallery.area#hill] the Hill tile shows its default size in inches, and Add adds the hill as typed", async () => {
    await show("in");
    focusOn(0, 0);
    await openGallery();

    await userEvent.click(tile("hill"));

    await expect.element(field("Outline")).toHaveTextContent("Oval");
    await expect.element(field("Width")).toHaveValue("12.0");
    await expect.element(field("Depth")).toHaveValue("8.0");
    await expect.element(field("Height")).toHaveValue("1.5");
    await userEvent.fill(field("Width"), "18");
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
    const [hill] = store.getState().terrain;
    expect(hill?.kind).toBe("hill");
    expect(hill?.size).toEqual({
      type: "area",
      outline: "oval",
      width: 457,
      depth: 203,
      height: 38,
    });
    expect(bridge().getTerrainSelection()).toEqual([hill?.id]);
  });

  it("[gallery.open#tabs] Add terrain turns terrain mode on, and the Fantasy tab shows its tiles with names, categories and thumbnails", async () => {
    await show();
    expect(bridge().getTerrainMode()).toBe(false);

    await openGallery();

    expect(bridge().getTerrainMode()).toBe(true);
    const tabs = dialog().getByRole("tab").elements();
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Nature",
      "Medieval",
      "Fantasy",
      "Futuristic",
    ]);
    await userEvent.click(dialog().getByRole("tab", { name: "Fantasy" }));
    await expect.element(tile("wizard-tower")).toBeVisible();
    const tiles = dialog().getByRole("tabpanel").getByRole("button").elements();
    expect(tiles.map((element) => element.textContent)).toEqual([
      "Wizard towerBuilding",
      "Standing stonesImpassable",
      "Ruined templeBuilding",
      "Giant mushroomsWood",
      "Crystal outcropImpassable",
    ]);
    const thumbnails = tiles.map((element) => element.querySelector("img"));
    for (const [i, image] of thumbnails.entries()) {
      expect(image?.getAttribute("src")).toBe(`/terrain/thumbs/${FANTASY[i]}.png`);
      await expect.poll(() => image?.complete && image.naturalWidth).toBe(THUMBNAIL_SIZE);
      expect(image?.naturalHeight).toBe(THUMBNAIL_SIZE);
    }
  });

  it("[gallery.open] Cancel and Escape close the gallery and add nothing", async () => {
    await show();
    await openGallery();
    await userEvent.click(dialogButton("Cancel"));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openGallery();
    await userEvent.click(tile("hill"));
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(applied).toEqual([]);
  });

  it("[gallery.area] Back returns to the tiles, and the next area starts from its defaults", async () => {
    await show("cm");
    await openGallery();
    await userEvent.click(tile("hill"));
    await userEvent.fill(field("Width"), "50");

    await userEvent.click(dialogButton("Back"));
    await userEvent.click(tile("hill"));

    await expect.element(field("Width")).toHaveValue("30.5");
  });

  it("[terrain-form.validation] a bad Width shows its message and disables Add", async () => {
    await show("in");
    await openGallery();
    await userEvent.click(tile("hill"));

    await userEvent.fill(field("Width"), "1.9");

    await expect.element(dialog().getByText("Enter a size from 2 to 48 in.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await userEvent.fill(field("Width"), "2");
    await expect.element(dialogButton("Add")).toBeEnabled();
  });
});
