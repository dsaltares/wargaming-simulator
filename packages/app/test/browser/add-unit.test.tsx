import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { UnitsChoice } from "#/logic/units.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { startNewGame } from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { storedUnits } from "./units-helpers.ts";
import { mountedCamera } from "./view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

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

function addedStands(before: GameState, after: GameState): Stand[] {
  const known = new Set(before.stands.map(({ id }) => id));
  return after.stands.filter(({ id }) => !known.has(id));
}

const dialog = () => page.getByRole("dialog", { name: "Add unit" });
const addButton = () => dialog().getByRole("button", { name: "Add", exact: true });
const field = (label: string) => dialog().getByLabelText(label);

async function openDialog() {
  await chooseToolbarItem(page, "Add", "Add unit");
  await expect.element(dialog()).toBeVisible();
}

async function choosePlayer(name: string) {
  await userEvent.click(field("Player"));
  await userEvent.click(page.getByRole("option", { name, exact: true }));
  await expect.element(field("Player")).toHaveTextContent(name);
}

async function chooseBase(label: string) {
  await userEvent.click(field("Base"));
  await userEvent.click(page.getByRole("menuitem", { name: label, exact: true }));
}

/** Opens the dialog, fills in a unit and clicks "Add". */
async function addUnit(
  base: string,
  stands: string,
  formation: "Close order" | "Skirmish",
  files = "",
) {
  await openDialog();
  await chooseBase(base);
  await userEvent.fill(field("Stands"), stands);
  await userEvent.click(dialog().getByRole("radio", { name: formation }));
  if (files !== "") {
    await userEvent.fill(field("Files"), files);
  }
  await userEvent.click(addButton());
}

describe("the Add unit dialog", () => {
  let store: AppStore;

  async function show(game: GameState = createNewGame(), units: UnitsChoice = "in") {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={storedUnits(store, units)} />);
    await mountedCamera();
  }

  function focusOn(x: number, y: number) {
    bridge().setCamera({ ...bridge().getCamera(), focus: { x, y } });
  }

  it("[unit.add-dialog#defaults] shows Unit 2, Player 1, Square 25 mm, 10 stands, close order in 5 files, Add enabled", async () => {
    await show();
    await openDialog();

    await expect.element(field("Name")).toHaveValue("Unit 2");
    await expect.element(field("Player")).toHaveTextContent("Player 1");
    await expect.element(field("Base")).toHaveTextContent("Square 25 mm");
    await expect.element(field("Stands")).toHaveValue("10");
    await expect.element(dialog().getByRole("radio", { name: "Close order" })).toBeChecked();
    await expect.element(field("Files")).toHaveValue("5");
    await expect.element(addButton()).toBeEnabled();
  });

  it("[unit.add-dialog#defaults] Add with the defaults puts a 10-stand, 5-file regiment at the focus, selected", async () => {
    await show(tableWith());
    focusOn(300, 200);
    await openDialog();
    await userEvent.click(addButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    const [unit] = store.getState().units;
    expect(unit).toMatchObject({ name: "Unit 1", formation: { type: "close-order", files: 5 } });
    expect(unit?.standIds).toHaveLength(10);
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [unit?.id] });
  });

  it("[unit.add-dialog#cancel] Cancel, then Escape, close the dialog and apply nothing", async () => {
    await show();

    await openDialog();
    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openDialog();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(bridge().commandCount()).toBe(0);
  });

  it("[player.add-field#remember] offers the players in order and starts at the last one added for, until a new game", async () => {
    await show();
    await openDialog();
    await expect.element(field("Player")).toHaveTextContent("Player 1");
    await userEvent.click(field("Player"));
    const options = page.getByRole("option").elements();
    expect(options.map((option) => option.textContent)).toEqual(["Player 1", "Player 2"]);
    await userEvent.click(page.getByRole("option", { name: "Player 2", exact: true }));
    await userEvent.click(addButton());
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(store.getState().units.at(-1)?.player).toBe(2);
    await openDialog();
    await expect.element(field("Player")).toHaveTextContent("Player 2");
    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));

    store.markSaved();
    await startNewGame(page, "Triumph!");
    await openDialog();
    await expect.element(field("Player")).toHaveTextContent("Player 1");
  });

  it("[player.add-field#cancel] Cancel doesn't keep the choice", async () => {
    await show();
    await openDialog();
    await choosePlayer("Player 2");
    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openDialog();
    await expect.element(field("Player")).toHaveTextContent("Player 1");
  });

  it("[unit.formation-fields#centimetres] Chain and Spread read 2.5 and 22.9 cm; Spread 2 disables Add", async () => {
    await show(createNewGame(), "cm");
    await openDialog();
    await userEvent.click(dialog().getByRole("radio", { name: "Skirmish" }));

    await expect.element(field("Chain")).toHaveValue("2.5");
    await expect.element(field("Spread")).toHaveValue("22.9");

    await userEvent.fill(field("Spread"), "2");

    await expect
      .element(dialog().getByText("Spread must be at least the chain distance."))
      .toBeVisible();
    await expect.element(addButton()).toBeDisabled();
  });

  it("[unit.formation-fields#centimetres] a skirmish unit in centimetres gets its distances in whole mm", async () => {
    await show(tableWith(), "cm");
    await openDialog();
    await userEvent.click(dialog().getByRole("radio", { name: "Skirmish" }));
    await userEvent.fill(field("Chain"), "3.3");
    await userEvent.fill(field("Spread"), "15.6");
    await userEvent.click(addButton());

    expect(store.getState().units[0]?.formation).toEqual({
      type: "skirmish",
      chain: 33,
      spread: 156,
    });
  });

  it("[unit.formation-fields#skirmish-files] Files reads 3 in Skirmish and 5 back in Close order", async () => {
    await show();
    await openDialog();

    await userEvent.click(dialog().getByRole("radio", { name: "Skirmish" }));
    await expect.element(field("Files")).toHaveValue("3");

    await userEvent.click(dialog().getByRole("radio", { name: "Close order" }));
    await expect.element(field("Files")).toHaveValue("5");
  });

  it("[unit.skirmish-layout#files] five Round 25 mm skirmishers in Files 2 go in rows of 2 and 3", async () => {
    await show(tableWith());
    focusOn(0, 0);

    await addUnit("Round 25 mm", "5", "Skirmish", "2");

    expect(store.getState().units[0]?.formation).toEqual({
      type: "skirmish",
      chain: 25,
      spread: 229,
    });
    expect(store.getState().stands.map(({ position }) => position)).toEqual([
      { x: -18.5, y: 19.2 },
      { x: 18.5, y: 19.2 },
      { x: -37, y: -12.8 },
      { x: 0, y: -12.8 },
      { x: 37, y: -12.8 },
    ]);
  });

  it("[unit.bases#presets] lists the presets in order, then Custom", async () => {
    await show(tableWith());
    await openDialog();
    await userEvent.click(field("Base"));

    const items = page.getByRole("menuitem").elements();
    expect(items.map((item) => item.textContent)).toEqual([
      ...PRESETS.map(([label]) => label),
      "Custom",
    ]);
  });

  // One test per preset: adding all of them in one test ran close to the test timeout on CI.
  it.each(PRESETS)("[unit.bases#presets] %s gives its base", async (label, base) => {
    await show(tableWith());
    const before = store.getState();
    await addUnit(label, "1", "Skirmish", "1");
    expect(addedStands(before, store.getState()).map((stand) => stand.base)).toEqual([base]);
  });

  it("[unit.add-dialog] Custom offers Rectangle, Round and Oval, with sizes in whole mm", async () => {
    await show(tableWith());
    await openDialog();
    await chooseBase("Custom");

    expect(dialog().getByRole("radiogroup", { name: "Shape" }).element().textContent).toBe(
      "RectangleRoundOval",
    );
    await expect.element(dialog().getByRole("radio", { name: "Rectangle" })).toBeChecked();
    await userEvent.fill(field("Width"), "40");
    await userEvent.fill(field("Depth"), "0");
    await expect.element(dialog().getByText("Enter a whole number from 1 to 300.")).toBeVisible();
    await expect.element(addButton()).toBeDisabled();

    await userEvent.click(dialog().getByRole("radio", { name: "Oval" }));
    await userEvent.fill(field("Depth"), "30");
    await userEvent.fill(field("Stands"), "1");
    await userEvent.fill(field("Files"), "1");
    await userEvent.click(addButton());

    expect(store.getState().stands[0]?.base).toEqual({ shape: "oval", width: 40, depth: 30 });
  });

  it("[unit.add-place#focus] six Square 25 mm stands in 3 files go round the focus, with new IDs, selected", async () => {
    await show(tableWith());
    focusOn(300, 200);

    await addUnit("Square 25 mm", "6", "Close order", "3");

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.add");
    const [unit] = store.getState().units;
    expect(unit?.formation).toEqual({ type: "close-order", files: 3 });
    expect(unit?.id).toMatch(NEW_ID);
    const stands = store.getState().stands;
    expect(stands.map(({ position }) => position)).toEqual([
      { x: 275, y: 212.5 },
      { x: 300, y: 212.5 },
      { x: 325, y: 212.5 },
      { x: 275, y: 187.5 },
      { x: 300, y: 187.5 },
      { x: 325, y: 187.5 },
    ]);
    for (const stand of stands) {
      expect(stand.facing).toBe(0);
      expect(stand.id).toMatch(NEW_ID);
    }
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [unit?.id] });
  });

  it("[unit.add-place#single] a single Round 32 mm skirmisher goes on the rounded focus", async () => {
    await show(tableWith());
    focusOn(300.4, 199.6);

    await addUnit("Round 32 mm", "1", "Skirmish", "1");

    expect(store.getState().stands).toMatchObject([
      { base: { shape: "round", diameter: 32 }, position: { x: 300, y: 200 } },
    ]);
  });

  it("[unit.add-place#nearest] a stand at a taken focus goes to (0, -25), touching the first", async () => {
    await show();
    const before = store.getState();
    focusOn(0, 0);

    await addUnit("Square 25 mm", "1", "Close order", "1");

    expect(addedStands(before, store.getState()).map(({ position }) => position)).toEqual([
      { x: 0, y: -25 },
    ]);
  });

  it("[unit.no-room#add] a full table shows the message and applies no command", async () => {
    await show(
      tableWith(standAt("stand-A-0000000000000", { shape: "rect", width: 1829, depth: 1219 }, 0)),
    );

    await addUnit("Round 25 mm", "1", "Skirmish", "1");

    await expect.element(page.getByText("No free space on the table for this unit.")).toBeVisible();
    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands).toHaveLength(1);
  });
});
