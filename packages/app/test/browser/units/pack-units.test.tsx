import { encodeGameFile } from "@wargaming/core/game-file.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { nanoid } from "nanoid";
import { type Camera, Quaternion, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { bridge, CLOSE_VIEW, type TablePoint } from "#test/browser/measure-helpers.tsx";
import { startNewGame } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem, menuItem, menuLabels, openToolbarMenu } from "#test/browser/toolbar.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const A = "stand-A-0000000000000";
/** Behind the rear-left corner (-20, -7.5) of a 40 × 15 mm stand at (0, 0), 15 mm out at 45°. */
const REAR_LEFT_HANDLE: TablePoint = { x: -20 - 15 / Math.SQRT2, y: -7.5 - 15 / Math.SQRT2 };
const FRONT_RIGHT: TablePoint = { x: 20, y: 7.5 };

/** A Triumph! game with one unit whose 40 × 15 mm stand is at (0, 0). */
function triumphUnit(): GameState {
  return { ...tableWith(standAt(A, { shape: "rect", width: 40, depth: 15 }, 0)), game: "triumph" };
}

/** `point` turned clockwise about `centre` by `radians`. */
function turnedClockwise(point: TablePoint, centre: TablePoint, radians: number): TablePoint {
  const x = point.x - centre.x;
  const y = point.y - centre.y;
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
  return { x: centre.x + x * cos + y * sin, y: centre.y - x * sin + y * cos };
}

/** The facing the stand is drawn at, in tenths of a degree (0 to 3599), from its forward axis. */
function drawnFacing(id: string): number {
  const stand = getScene()?.getObjectByName(`stand:${id}`);
  const forward = new Vector3(0, 0, -1).applyQuaternion(
    stand?.getWorldQuaternion(new Quaternion()) ?? new Quaternion(Number.NaN),
  );
  const degrees = (Math.atan2(forward.x, -forward.z) * 180) / Math.PI;
  return (Math.round(degrees * 10) + 3600) % 3600;
}

const testId = (id: string) => page.getByTestId(id);

describe("Triumph! measures in MU", () => {
  let store: AppStore;
  let view: Camera;
  let picks: PickedFile[];

  async function show(game: GameState) {
    await resetTheme();
    localStorage.setItem("wargaming.units", '"cm"');
    localStorage.setItem("wargaming.snap", "false");
    store = createAppStore(game);
    picks = [];
    const files: GameFiles = {
      download: () => undefined,
      pick: () => Promise.resolve(picks.shift() ?? null),
      now: () => new Date(2026, 11, 22, 9, 5),
    };
    await render(<App store={store} platform="Windows" files={files} />);
    await closeView();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  async function closeView() {
    await mountedCamera();
    bridge().setCamera(CLOSE_VIEW);
    await frames(2);
    view = await mountedCamera();
  }

  /** Presses the left button over `from` and moves, still pressed, to over each of `through`. */
  async function press(from: TablePoint, ...through: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
      ...through.map((point) => ({ target, coords: pixelOf(view, point) })),
    ]);
  }

  async function measure(from: TablePoint, to: TablePoint) {
    await userEvent.keyboard("{KeyM}");
    await press(from, to);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    localStorage.removeItem("wargaming.snap");
  });

  it("[pack.units#ruler] a 100 mm ruler in a new Triumph! game reads 5.0 MU", async () => {
    await show(newGameFor(PACKS.triumph, nanoid));

    await measure({ x: -50, y: 0 }, { x: 50, y: 0 });

    await expect.element(testId("measure-label")).toHaveTextContent("5.0 MU");
  });

  it("[pack.units#drag] a Shift-drag 60 mm ahead reads 3.0 MU", async () => {
    await show(triumphUnit());

    await userEvent.keyboard("{Shift>}");
    await press({ x: 0, y: 0 }, { x: 0, y: 30 }, { x: 0, y: 60 });

    await expect.element(testId("move-label")).toBeVisible();
    await expect.element(testId("move-label")).toHaveTextContent("3.0 MU");
  });

  it("[pack.units#wheel] a 33 mm arc snaps to 40 mm with Shift: turned 57.3°, reading 2.0 MU", async () => {
    await show(triumphUnit());
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => getScene()?.getObjectByName("wheel-handle:left")?.visible).toBe(true);

    await press(REAR_LEFT_HANDLE, turnedClockwise(REAR_LEFT_HANDLE, FRONT_RIGHT, 33 / 40));
    await userEvent.keyboard("{Shift>}");

    await expect.poll(() => drawnFacing(A)).toBe(573);
    await expect.element(testId("wheel-label")).toHaveTextContent("2.0 MU");
  });

  it("[pack.follow#load] loading a Triumph! game hides Units and reads MU", async () => {
    await show(createNewGame());
    expect(menuLabels(await openToolbarMenu(page, "Game"))).toContain("Units");
    await userEvent.keyboard("{Escape}");

    const saved = createAppStore(newGameFor(PACKS.triumph, nanoid)).getHistory();
    picks.push({ name: "triumph.json", text: encodeGameFile(saved) });
    await chooseToolbarItem(page, "Game", "Load game…");
    await expect.poll(() => store.getState().game).toBe("triumph");

    expect(menuLabels(await openToolbarMenu(page, "Game"))).not.toContain("Units");
    await userEvent.keyboard("{Escape}");
    await closeView();
    await measure({ x: -50, y: 0 }, { x: 50, y: 0 });
    await expect.element(testId("measure-label")).toHaveTextContent("5.0 MU");
  });

  it("[pack.follow#load] a new Generic game after a Triumph! game marks Centimetres again", async () => {
    await show(newGameFor(PACKS.triumph, nanoid));
    expect(menuLabels(await openToolbarMenu(page, "Game"))).not.toContain("Units");
    await userEvent.keyboard("{Escape}");

    await startNewGame(page);
    const units = await openToolbarMenu(page, "Game", "Units");
    expect(menuItem(units, "Centimetres").getAttribute("aria-checked")).toBe("true");
    await userEvent.keyboard("{Escape}");
  });
});
