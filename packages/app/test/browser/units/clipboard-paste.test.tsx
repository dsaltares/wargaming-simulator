import type { Command } from "@wargaming/core/commands/command.ts";
import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  standAt,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { encodeClipboard } from "#/logic/clipboard.ts";
import type { Selection } from "#/logic/selection.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { CLIPBOARD_KEY, type ClipboardStorage, memoryStorage } from "#/renderer/clipboard-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "#test/browser/measure-helpers.tsx";
import { startNewGame } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem, isDisabled, menuItem, openToolbarMenu } from "#test/browser/toolbar.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const H = "HouSEAq8_Pw3rTz-k7Ld5";
const R = "RoCKsAq8_Pw3rTz-k7Ld5";
const OBJECTIVE = "ObjeCTq8_Pw3rTz-k7Ld5";
const SPEARMEN_UNIT = "SpearUnit00000000000A";
const SPEARMEN_STAND = "SpearStand0000000000A";
const NO_ROOM = "No free space on the table to paste.";
const STORAGE_FULL = "Couldn't copy: browser storage is full.";
const FORMAT_TEXT =
  '{"format":"wargaming-clipboard","version":1,"paste":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}],"terrain":[],"looseTokens":[]}}';

const SPEARMEN: TablePasteArgs = {
  units: [
    {
      unit: unitOf(SPEARMEN_UNIT, [SPEARMEN_STAND], undefined, "Spearmen"),
      stands: [standAt(SPEARMEN_STAND, SQUARE_25, 0)],
    },
  ],
  terrain: [],
  looseTokens: [],
};

function house(id: string, x: number): TerrainPiece {
  return { id, kind: "house", position: { x, y: 0 }, facing: 0, size: { type: "model" } };
}

const HOUSE_ONLY: TablePasteArgs = { units: [], terrain: [house(H, 0)], looseTokens: [] };

const unitsSelected = (...ids: string[]): Selection => ({ kind: "units", ids });

/** Storage already holding `paste` as the clipboard. */
function holding(paste: TablePasteArgs): ClipboardStorage {
  const storage = memoryStorage();
  storage.setItem(CLIPBOARD_KEY, encodeClipboard({ game: "generic", paste }));
  return storage;
}

type Shown = { store: AppStore; camera: CameraStore; applied: Command[] };

async function show(
  game: GameState,
  selected: Selection = unitsSelected(),
  clipboard: ClipboardStorage = memoryStorage(),
): Promise<Shown> {
  await resetTheme();
  const store = createAppStore(game);
  const camera = createCameraStore();
  const selection = createSelectionStore(selected);
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  await render(
    <App
      store={store}
      camera={camera}
      selection={selection}
      platform="Windows"
      clipboard={clipboard}
    />,
  );
  return { store, camera, applied };
}

function focusAt(camera: CameraStore, x: number, y: number): void {
  camera.setParams({ ...camera.getParams(), focus: { x, y } });
}

const choose = (item: string) => chooseToolbarItem(page, "Edit", item);

const toggleTerrain = () =>
  userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Terrain" }));

async function pasteEnabled(): Promise<boolean> {
  const menu = await openToolbarMenu(page, "Edit");
  const enabled = !isDisabled(menuItem(menu, "Paste"));
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return enabled;
}

function pasted(command: Command | undefined): TablePasteArgs {
  if (command?.type !== "table.paste") {
    throw new Error(`Expected a table.paste, got ${command?.type}`);
  }
  return command.args;
}

afterEach(() => {
  localStorage.removeItem(CLIPBOARD_KEY);
});

describe("where a paste goes", () => {
  it("[clip.place-units#aside] pasting a new game's unit onto itself puts the copy at (0, -25)", async () => {
    const { applied } = await show(newGame(), unitsSelected(NEW_GAME_UNIT_ID));

    await choose("Copy");
    await choose("Paste");

    const [{ stands }] = pasted(applied[0]).units as [TablePasteArgs["units"][number]];
    expect(stands.map(({ position }) => position)).toEqual([{ x: 0, y: -25 }]);
  });

  it("[clip.place-units#no-room] a table-sized stand pastes nothing and shows the no-room message", async () => {
    const whole: Base = { shape: "rect", width: 1829, depth: 1219 };
    const unitId = "WholeUnit00000000000A";
    const game = tableWithUnits({
      unit: unitOf(unitId, ["WholeStand0000000000A"]),
      stands: [standAt("WholeStand0000000000A", whole, 0)],
    });
    const { applied } = await show(game, unitsSelected(unitId));

    await choose("Copy");
    await choose("Paste");

    await expect.element(page.getByText(NO_ROOM)).toBeVisible();
    expect(applied).toEqual([]);
  });

  it("[clip.place-clamp#terrain] H and R pasted at (900, 0) land at (814, 0) and (914, 0), both selected", async () => {
    const game = { ...createNewGame(), terrain: [house(H, 0), house(R, 100)] };
    const { camera, applied } = await show(game);
    await toggleTerrain();
    await choose("Select all");
    await choose("Copy");

    focusAt(camera, 900, 0);
    await choose("Paste");

    const { terrain } = pasted(applied[0]);
    expect(terrain.map(({ position }) => position)).toEqual([
      { x: 814, y: 0 },
      { x: 914, y: 0 },
    ]);
    expect(bridge().getTerrainSelection()).toEqual(terrain.map(({ id }) => id));
  });

  it("[clip.place-clamp#token] an objective pasted at (0, -700) lands at (0, -609), the only selected token", async () => {
    const objective: LooseToken = {
      id: OBJECTIVE,
      kind: "objective",
      position: { x: 0, y: 0 },
      number: 1,
    };
    const game = { ...createNewGame(), looseTokens: [objective] };
    const { camera, applied } = await show(game, { kind: "loose", ids: [OBJECTIVE] });
    await choose("Copy");

    focusAt(camera, 0, -700);
    await choose("Paste");

    const [token] = pasted(applied[0]).looseTokens as [LooseToken];
    expect(token.position).toEqual({ x: 0, y: -609 });
    expect(bridge().getSelection()).toEqual({ kind: "loose", ids: [token.id] });
  });
});

describe("pasting switches terrain mode", () => {
  it("[clip.mode#to-terrain] pasting a house turns terrain mode on, selects only it and no unit", async () => {
    const game = createNewGame();
    const { applied } = await show(
      game,
      unitsSelected(game.units[0]?.id ?? ""),
      holding(HOUSE_ONLY),
    );

    await choose("Paste");

    const [copy] = pasted(applied[0]).terrain as [TerrainPiece];
    expect(bridge().getTerrainMode()).toBe(true);
    expect(bridge().getTerrainSelection()).toEqual([copy.id]);
    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[clip.mode#from-terrain] pasting a unit in terrain mode turns it off, selects only the unit and no piece", async () => {
    const game = { ...createNewGame(), terrain: [house(H, 300)] };
    const { applied } = await show(game, unitsSelected(), holding(SPEARMEN));
    await toggleTerrain();
    await choose("Select all");
    expect(bridge().getTerrainSelection()).toEqual([H]);

    await choose("Paste");

    const [{ unit }] = pasted(applied[0]).units as [TablePasteArgs["units"][number]];
    expect(bridge().getTerrainMode()).toBe(false);
    expect(bridge().getSelection()).toEqual(unitsSelected(unit.id));
    expect(bridge().getTerrainSelection()).toEqual([]);
  });
});

describe("the clipboard in this browser", () => {
  it("[clip.storage#format] copying a new game's unit stores exactly the spec's text", async () => {
    localStorage.removeItem(CLIPBOARD_KEY);
    await show(newGame(), unitsSelected(NEW_GAME_UNIT_ID), localStorage);

    await choose("Copy");

    expect(localStorage.getItem(CLIPBOARD_KEY)).toBe(FORMAT_TEXT);
  });

  it("[clip.storage#new-game] Spearmen copied, then New game and Paste, adds a second unit named Spearmen", async () => {
    const game = tableWithUnits(SPEARMEN.units[0] as TablePasteArgs["units"][number]);
    const { store } = await show(game, unitsSelected(SPEARMEN_UNIT));
    await choose("Copy");

    await startNewGame(page);
    await choose("Paste");

    expect(store.getState().units.map(({ name }) => name)).toEqual(["Unit 1", "Spearmen"]);
  });

  it("[clip.storage#other-tab] another tab's copy enables Paste here, and Paste adds that unit", async () => {
    localStorage.removeItem(CLIPBOARD_KEY);
    const { applied } = await show(createNewGame(), unitsSelected(), localStorage);
    expect(await pasteEnabled()).toBe(false);

    localStorage.setItem(CLIPBOARD_KEY, FORMAT_TEXT);
    window.dispatchEvent(
      new StorageEvent("storage", { key: CLIPBOARD_KEY, newValue: FORMAT_TEXT }),
    );

    expect(await pasteEnabled()).toBe(true);
    await choose("Paste");
    const [{ unit, stands }] = pasted(applied[0]).units as [TablePasteArgs["units"][number]];
    expect(unit.name).toBe("Unit 2");
    expect(stands.map(({ base }) => base)).toEqual([SQUARE_25]);
  });

  it("[clip.storage-full#cut] Cut with storage refusing writes applies nothing, shows the message and keeps Spearmen", async () => {
    const stored = holding(SPEARMEN);
    const full: ClipboardStorage = {
      getItem: (key) => stored.getItem(key),
      setItem: () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      },
    };
    const game = createNewGame();
    const { applied } = await show(game, unitsSelected(game.units[0]?.id ?? ""), full);

    await choose("Cut");

    await expect.element(page.getByText(STORAGE_FULL)).toBeVisible();
    expect(applied).toEqual([]);
    expect(
      bridge()
        .getClipboard()
        ?.units.map(({ unit }) => unit.name),
    ).toEqual(["Spearmen"]);
  });
});
