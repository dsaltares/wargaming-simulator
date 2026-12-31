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
import { bridge, type TablePoint } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { storedUnits } from "#test/browser/units-helpers.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const ACROSS_ERROR =
  "Irregular outlines are narrower than their width and depth. This one must be at least 4 MU across.";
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

  async function fill(label: string, value: string) {
    await userEvent.fill(field(label), value);
    await expect.element(field(label)).toHaveValue(value);
  }

  async function choose(label: string, option: string) {
    await userEvent.click(field(label));
    await userEvent.click(page.getByRole("option", { name: option, exact: true }));
    await expect.element(field(label)).toHaveTextContent(option);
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

  it("[pack.terrain-ranges#hill] the Gentle hill's Height starts at 1.0 MU, 0.4 shows its message, and Add with 2 adds a hill 40 mm tall", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("hill"));

    await expect.element(field("Height")).toHaveValue("1.0");
    await fill("Height", "0.4");
    await expect.element(message(HEIGHT_ERROR)).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await fill("Height", "2");
    await expect.element(message(HEIGHT_ERROR)).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    const [hill] = store.getState().terrain;
    expect(hill?.kind).toBe("hill");
    expect(hill?.size).toMatchObject({ type: "area", height: 40 });
  });

  it("[pack.terrain-sizes#ranges] Woods show each Size and Shape's width and depth messages and disable Add", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("wood"));

    await fill("Width", "8.1");
    await expect.element(message("Enter a width from 4 to 8 MU.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await choose("Size", "Large");
    await fill("Depth", "5.9");
    await expect.element(message("Enter a depth from 6 to 8 MU.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await choose("Size", "Small");
    await choose("Shape", "Edge");
    await fill("Width", "5.9");
    await expect.element(message("Enter a width from 6 to 12 MU.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await choose("Size", "Large");
    await fill("Depth", "6.1");
    await expect.element(message("Enter a depth from 3 to 6 MU.")).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
  });

  it("[pack.terrain-across#blob] a Small Irregular 1 marsh is wide enough at 7 × 6, too narrow at 4 × 4, and an oval at 4 × 4 is not", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("marsh"));

    await expect.element(field("Outline")).toHaveTextContent("Irregular 1");
    await fill("Width", "7");
    await fill("Depth", "6");
    await expect.element(message(ACROSS_ERROR)).not.toBeInTheDocument();
    await expect.element(dialogButton("Add")).toBeEnabled();
    await userEvent.fill(field("Width"), "4");
    await fill("Depth", "4");
    await expect.element(message(ACROSS_ERROR)).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await choose("Outline", "Oval");
    await expect.element(message(ACROSS_ERROR)).not.toBeInTheDocument();
    await expect.element(dialogButton("Add")).toBeEnabled();
  });

  it("[pack.terrain-fields#edge] a Large Edge steep hill reads its starting fields and is added on the near edge", async () => {
    await show(triumphGame());
    bridge().setCamera({ ...bridge().getCamera(), focus: { x: 0, y: 200 } });
    await openGallery();
    await userEvent.click(tile("steep-hill"));

    await expect.element(field("Size")).toHaveTextContent("Small");
    await expect.element(field("Shape")).toHaveTextContent("Ordinary");
    await expect.element(field("Outline")).toHaveTextContent("Oval");
    await expect.element(field("Width")).toHaveValue("7.0");
    await expect.element(field("Depth")).toHaveValue("6.0");
    await expect.element(field("Height")).toHaveValue("1.5");
    await choose("Size", "Large");
    await expect.element(field("Width")).toHaveValue("12.0");
    await expect.element(field("Depth")).toHaveValue("8.0");
    await choose("Shape", "Edge");
    await expect.element(field("Width")).toHaveValue("12.0");
    await expect.element(field("Depth")).toHaveValue("5.0");
    await expect.element(field("Outline")).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Add"));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect
      .poll(() => store.getState().terrain[0])
      .toMatchObject({
        kind: "steep-hill",
        position: { x: 0, y: 270 },
        facing: 1800,
        size: { type: "area", outline: "half-oval", width: 240, depth: 100, height: 30 },
      });
  });

  it("[pack.terrain-fields] every area Triumph! offers opens Small, Ordinary, at 7.0 × 6.0, with no message", async () => {
    await show(triumphGame());
    await openGallery();
    for (const kind of [
      "hill",
      "wooded-hill",
      "wood",
      "field",
      "rough",
      "dunes",
      "oasis",
      "village",
    ]) {
      await userEvent.click(tile(kind));
      await expect.element(field("Size")).toHaveTextContent("Small");
      await expect.element(field("Shape")).toHaveTextContent("Ordinary");
      await expect.element(field("Width")).toHaveValue("7.0");
      await expect.element(field("Depth")).toHaveValue("6.0");
      await expect.element(dialogButton("Add")).toBeEnabled();
      const invalid = dialog()
        .getByRole("textbox")
        .elements()
        .filter((input) => input.getAttribute("aria-invalid") === "true");
      expect(invalid).toEqual([]);
      await userEvent.click(dialogButton("Back"));
    }
  });

  it("[pack.terrain-ranges#river] the Stream starts at 1.5 MU, bad widths show its message, and Draw with 2 draws a river 40 mm wide", async () => {
    await show(triumphGame());
    await openGallery();
    await userEvent.click(tile("river"));

    await expect.element(field("Width")).toHaveValue("1.5");
    await fill("Width", "0.9");
    await expect.element(message(STREAM_ERROR)).toBeVisible();
    await expect.element(dialogButton("Draw")).toBeDisabled();
    await fill("Width", "2.1");
    await expect.element(message(STREAM_ERROR)).toBeVisible();
    await fill("Width", "2");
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
    await fill("Width", "1.1");
    await expect.element(message(ROAD_ERROR)).toBeVisible();
    await expect.element(dialogButton("Draw")).toBeDisabled();
    await fill("Width", "0.4");
    await expect.element(message(ROAD_ERROR)).toBeVisible();
    await fill("Width", "0.5");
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
    await fill("Depth", "1.4");
    await expect.element(message(COAST_ERROR)).toBeVisible();
    await expect.element(dialogButton("Add")).toBeDisabled();
    await fill("Depth", "3.1");
    await expect.element(message(COAST_ERROR)).toBeVisible();
    await fill("Depth", "3");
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
