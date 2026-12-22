import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge, type TablePoint } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { storedUnits } from "./units-helpers.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

const SIZE_ERROR = "Enter a size from 2.5 to 60 MU.";
const HEIGHT_ERROR = "Enter a height from 0.5 to 7.5 MU.";
const STREAM_ERROR = "Enter a width from 1 to 2 MU.";
const ROAD_ERROR = "Enter a width from 0.5 to 1 MU.";
const COAST_ERROR = "Enter a depth from 1.5 to 3 MU.";

const dialog = () => page.getByRole("dialog", { name: "Add terrain" });
const tile = (kind: string) => dialog().getByTestId(`terrain-tile:${kind}`);
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });
const message = (text: string) => dialog().getByText(text, { exact: true });

const triumphGame = () => newGameFor(PACKS.triumph, nanoid);

describe("terrain in Triumph!", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={storedUnits(store, "in")} />);
    view = await mountedCamera();
  }

  async function openGallery() {
    await chooseToolbarItem(page, "Add", "Add terrain");
    await expect.element(dialog()).toBeVisible();
  }

  async function fillAndExpect(label: string, value: string, error: string | null) {
    await userEvent.fill(field(label), value);
    if (error === null) {
      await expect.element(field(label)).toHaveValue(value);
    } else {
      await expect.element(message(error)).toBeVisible();
    }
  }

  async function clickAt(...points: TablePoint[]) {
    for (const point of points) {
      await userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, point),
        keys: "[MouseLeft]",
      });
    }
    await frames(1);
  }

  const tileTexts = () =>
    dialog()
      .getByRole("tabpanel")
      .getByRole("button")
      .elements()
      .map((element) => [...element.querySelectorAll("span")].map((span) => span.textContent));

  const tabNames = () =>
    dialog()
      .getByRole("tab")
      .elements()
      .map((tab) => tab.textContent);

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[pack.terrain#gallery] a new Triumph! game's gallery has only Nature, with its fifteen tiles' names and types in order", async () => {
    await show(triumphGame());

    await openGallery();

    expect(tabNames()).toEqual(["Nature"]);
    await expect.element(tile("hill")).toBeVisible();
    expect(tileTexts()).toEqual([
      ["Gentle hill", "Open"],
      ["Steep hill", "Difficult"],
      ["Wooded hill", "Difficult"],
      ["Woods", "Difficult"],
      ["Ploughed field", "Difficult"],
      ["Rough", "Difficult"],
      ["Marsh", "Difficult"],
      ["Dunes", "Difficult"],
      ["Oasis", "Difficult"],
      ["Village", "Difficult"],
      ["Coast", "Impassable"],
      ["Stream", "Difficult"],
      ["Road", "Open"],
      ["Small bridge", "Open"],
      ["Ford", "Open"],
    ]);
  });

  it("[pack.terrain#gallery] a Generic game's gallery keeps its four tabs and its own names", async () => {
    await show(createNewGame());

    await openGallery();

    expect(tabNames()).toEqual(["Nature", "Medieval", "Fantasy", "Futuristic"]);
    await expect.element(tile("house")).toBeVisible();
    expect(tileTexts().slice(0, 2)).toEqual([
      ["Hill", "Hill"],
      ["Steep hill", "Hill"],
    ]);
  });

  it("[pack.terrain-ranges#hill] the Gentle hill fields read MU, bad sizes show the MU messages, and Add adds the hill in mm", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("hill"));

    await expect.element(field("Width")).toHaveValue("15.3");
    await expect.element(field("Depth")).toHaveValue("10.2");
    await expect.element(field("Height")).toHaveValue("1.9");
    await fillAndExpect("Width", "2.4", SIZE_ERROR);
    await expect.element(dialogButton("Add")).toBeDisabled();
    await fillAndExpect("Width", "60.1", SIZE_ERROR);
    await fillAndExpect("Width", "12", null);
    await expect.element(message(SIZE_ERROR)).not.toBeInTheDocument();
    await fillAndExpect("Depth", "8", null);
    await fillAndExpect("Height", "0.4", HEIGHT_ERROR);
    await fillAndExpect("Height", "2", null);
    await expect.element(message(HEIGHT_ERROR)).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    const [hill] = store.getState().terrain;
    expect(hill?.kind).toBe("hill");
    expect(hill?.size).toMatchObject({ type: "area", width: 240, depth: 160, height: 40 });
  });

  it("[pack.terrain-ranges#river] the Stream starts at 1.5 MU, bad widths show its message, and Draw with 2 draws a river 40 mm wide", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("river"));

    await expect.element(field("Width")).toHaveValue("1.5");
    await fillAndExpect("Width", "0.9", STREAM_ERROR);
    await expect.element(dialogButton("Draw")).toBeDisabled();
    await fillAndExpect("Width", "2.1", STREAM_ERROR);
    await fillAndExpect("Width", "2", null);
    await expect.element(message(STREAM_ERROR)).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Draw"));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.poll(() => bridge().getPathDraw()).toEqual([]);
    await clickAt({ x: -300, y: 0 }, { x: 300, y: 0 });
    await userEvent.keyboard("{Enter}");
    await expect
      .poll(() => store.getState().terrain[0]?.size)
      .toMatchObject({ type: "path", width: 40 });
    expect(store.getState().terrain[0]?.kind).toBe("river");
  });

  it("[pack.terrain-ranges] the Road starts at 1.0 MU and refuses widths outside 0.5 to 1 MU", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("road"));

    await expect.element(field("Width")).toHaveValue("1.0");
    await fillAndExpect("Width", "1.1", ROAD_ERROR);
    await expect.element(dialogButton("Draw")).toBeDisabled();
    await fillAndExpect("Width", "0.4", ROAD_ERROR);
    await fillAndExpect("Width", "0.5", null);
    await expect.element(message(ROAD_ERROR)).not.toBeInTheDocument();
    await expect.element(dialogButton("Draw")).toBeEnabled();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it("[pack.terrain-ranges#coast] the Coast offers Left and Right, bad depths show its message, and a Right coast 3 MU deep is added", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("coast"));

    await expect.element(field("Depth")).toHaveValue("2.0");
    await userEvent.click(field("Edge"));
    const options = page.getByRole("option").elements();
    expect(options.map((option) => option.textContent)).toEqual(["Left", "Right"]);
    await userEvent.click(page.getByRole("option", { name: "Right", exact: true }));
    await fillAndExpect("Depth", "1.4", COAST_ERROR);
    await expect.element(dialogButton("Add")).toBeDisabled();
    await fillAndExpect("Depth", "3.1", COAST_ERROR);
    await fillAndExpect("Depth", "3", null);
    await expect.element(message(COAST_ERROR)).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect
      .poll(() => store.getState().terrain[0])
      .toMatchObject({
        kind: "coast",
        position: { x: 450, y: 0 },
        facing: 2700,
        size: { type: "area", outline: "shore", width: 640, depth: 60 },
      });
  });
});
