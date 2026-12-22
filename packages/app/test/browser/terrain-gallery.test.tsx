import type { GameState } from "@wargaming/core/model/game-state.ts";
import { TERRAIN_KINDS } from "@wargaming/core/model/terrain-kinds.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { Box3, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { THUMBNAIL_SIZE } from "#/logic/terrain-thumbnail.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { TERRAIN_PICK_PREFIX } from "#/renderer/terrain/pick-proxy.tsx";
import { PLACEHOLDER_NAME } from "#/renderer/terrain/terrain-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { storedUnits } from "./units-helpers.ts";
import { mountedCamera } from "./view-helpers.ts";

const NEW_KINDS = [
  "steep-hill",
  "wooded-hill",
  "marsh",
  "dunes",
  "oasis",
  "village",
  "coast",
  "bridge-small",
  "ford",
] as const;
const FANTASY = ["wizard-tower", "standing-stones", "ruined-temple", "mushroom-grove", "crystals"];
const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

const dialog = () => page.getByRole("dialog", { name: "Add terrain" });
const tile = (kind: string) => dialog().getByTestId(`terrain-tile:${kind}`);
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

async function chooseOption(label: string, option: string) {
  await userEvent.click(field(label));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
}

/** The meshes drawn for the piece with some size, besides its pick proxy and placeholder. */
function drawnMeshes(id: string): number {
  let count = 0;
  getScene()
    ?.getObjectByName(`terrain:${id}`)
    ?.traverse((object) => {
      const own = !object.name.startsWith(TERRAIN_PICK_PREFIX) && object.name !== PLACEHOLDER_NAME;
      if (object instanceof Mesh && own) {
        const size = new Box3().setFromObject(object).getSize(new Vector3());
        count += size.x > 1 && size.z > 1 ? 1 : 0;
      }
    });
  return count;
}

describe("the Add terrain gallery", () => {
  let store: AppStore;
  let applied: unknown[];

  async function show(units: UnitsChoice = "in", game: GameState = createNewGame()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={storedUnits(store, units)} />);
    await mountedCamera();
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  function focusOn(x: number, y: number) {
    bridge().setCamera({ ...bridge().getCamera(), focus: { x, y } });
  }

  async function openGallery() {
    await chooseToolbarItem(page, "Add", "Add terrain");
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

  it("[gallery.area] Half oval is the Outline's sixth option, and a half oval hill lies on the nearest edge", async () => {
    await show("in");
    focusOn(-500, 550);
    await openGallery();
    await userEvent.click(tile("hill"));

    await userEvent.click(field("Outline"));
    const options = page.getByRole("option").elements();
    expect(options.map((option) => option.textContent)).toEqual([
      "Oval",
      "Rounded rectangle",
      "Irregular 1",
      "Irregular 2",
      "Irregular 3",
      "Half oval",
    ]);
    await userEvent.click(page.getByRole("option", { name: "Half oval", exact: true }));
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
    const [hill] = store.getState().terrain;
    expect(hill).toMatchObject({
      position: { x: -500, y: 508 },
      facing: 1800,
      size: { type: "area", outline: "half-oval", width: 305, depth: 203, height: 38 },
    });
    expect(bridge().getTerrainSelection()).toEqual([hill?.id]);
  });

  it("[gallery.coast#far] a coast on the far edge with a Depth of 4 in is 1829 × 102 mm at (0, 559) facing 1800", async () => {
    await show("in");
    focusOn(300, -200);
    await openGallery();
    await userEvent.click(tile("coast"));

    await expect.element(field("Edge")).toHaveTextContent("Left");
    await expect.element(field("Depth")).toHaveValue("2.0");
    await chooseOption("Edge", "Far");
    await userEvent.fill(field("Depth"), "0.7");
    await expect.element(dialog().getByText("Enter a depth from 0.8 to 12 in.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await userEvent.fill(field("Depth"), "4");
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    const [coast] = store.getState().terrain;
    expect(applied).toEqual([{ type: "terrain.add", args: { piece: coast } }]);
    expect(coast).toEqual({
      id: expect.stringMatching(NEW_ID),
      kind: "coast",
      position: { x: 0, y: 559 },
      facing: 1800,
      size: { type: "area", outline: "shore", width: 1829, depth: 102 },
    });
    expect(bridge().getTerrainSelection()).toEqual([coast?.id]);
  });

  it("[gallery.coast] Edge offers Left, Right, Far and Near; a bad Depth in cm disables Add; a Left coast is as long as the edge", async () => {
    await show("cm");
    await openGallery();
    await userEvent.click(tile("coast"));

    await userEvent.click(field("Edge"));
    const options = page.getByRole("option").elements();
    expect(options.map((option) => option.textContent)).toEqual(["Left", "Right", "Far", "Near"]);
    await userEvent.click(page.getByRole("option", { name: "Left", exact: true }));
    await userEvent.fill(field("Depth"), "30.1");
    await expect.element(dialog().getByText("Enter a depth from 2 to 30 cm.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await userEvent.fill(field("Depth"), "6");
    await userEvent.click(dialogButton("Add"));

    await expect
      .poll(() => store.getState().terrain[0])
      .toMatchObject({
        position: { x: -885, y: 0 },
        facing: 900,
        size: { type: "area", outline: "shore", width: 1219, depth: 60 },
      });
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

  it("[gallery.open] at 1280 × 800 Nature's 24 tiles scroll inside the dialog, its tabs and Cancel in view", async () => {
    await page.viewport(1280, 800);
    await show();
    await openGallery();

    const panel = dialog().getByRole("tabpanel").element();
    expect(panel.querySelectorAll("[data-testid^='terrain-tile:']")).toHaveLength(24);
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    for (const element of [
      dialog().getByRole("tab", { name: "Nature" }).element(),
      dialogButton("Cancel").element(),
    ]) {
      const { top, bottom } = element.getBoundingClientRect();
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(800);
    }
  });

  it.each(NEW_KINDS)(
    "[terrain.catalog#nature] a %s can be added from a Generic game's gallery and is drawn",
    async (kind) => {
      await show();
      focusOn(0, 0);
      await openGallery();

      await userEvent.click(tile(kind));
      if (TERRAIN_KINDS[kind].type === "area") {
        await userEvent.click(dialogButton("Add"));
      }

      await expect.element(dialog()).not.toBeInTheDocument();
      const [piece] = store.getState().terrain;
      expect(piece?.kind).toBe(kind);
      await expect.poll(() => drawnMeshes(piece?.id ?? ""), { timeout: 5000 }).toBeGreaterThan(0);
    },
  );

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
