import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { type Camera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { HANDLE_REACH } from "#/logic/rotate.ts";
import {
  HANDLE_BALL_NAME,
  HANDLE_STICK_NAME,
  ROTATE_HANDLE_NAME,
  TERRAIN_ROTATE_HANDLE_NAME,
  WHEEL_HANDLE_NAMES,
} from "#/renderer/rotate-handle.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { bridge } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };
/** A drawn stick in table mm: `from` is its end away from the ball. */
type Stick = { from: TablePoint; ball: TablePoint };

const HOUSE = "AAAAAxxq8_Pw3rTz-k7Ld5";

function tablePoint(at: Vector3): TablePoint {
  return { x: at.x, y: -at.z };
}

/** The stick of the named handle while it is shown, read from the drawn meshes. */
function stickOf(name: string): Stick | null {
  const handle = getScene()?.getObjectByName(name);
  const ball = handle?.getObjectByName(HANDLE_BALL_NAME);
  const stick = handle?.getObjectByName(HANDLE_STICK_NAME);
  if (handle?.visible !== true || ball === undefined || stick === undefined) {
    return null;
  }
  handle.updateWorldMatrix(true, true);
  const centre = ball.getWorldPosition(new Vector3());
  const ends = [HANDLE_REACH / 2, -HANDLE_REACH / 2].map((y) =>
    stick.localToWorld(new Vector3(0, y, 0)),
  );
  const from = ends.reduce((far, end) =>
    end.distanceTo(centre) > far.distanceTo(centre) ? end : far,
  );
  return { from: tablePoint(from), ball: tablePoint(centre) };
}

function offFrom(point: TablePoint, expected: TablePoint): number {
  return Math.hypot(point.x - expected.x, point.y - expected.y);
}

function expectStick(name: string, from: TablePoint, ball: TablePoint) {
  const stick = stickOf(name);
  expect(stick).not.toBeNull();
  expect(offFrom(stick?.from ?? from, from)).toBeLessThanOrEqual(0.5);
  expect(offFrom(stick?.ball ?? ball, ball)).toBeLessThanOrEqual(0.5);
}

describe("the handles' sticks", () => {
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    await render(<App store={createAppStore(game)} />);
    view = await mountedCamera();
  }

  async function clickAt(point: TablePoint) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
  }

  async function showClickedStand() {
    const game = createNewGame();
    await show(game);
    const [stand] = game.stands;
    await expect.poll(() => getScene()?.getObjectByName(`stand:${stand?.id}`)).toBeTruthy();
    await clickAt(stand?.position ?? { x: 0, y: 0 });
  }

  it("[rotate.stick#rotate] a stand's rotate handle stick runs from (0, -12.5) to its ball at (0, -27.5)", async () => {
    await showClickedStand();

    await expect.poll(() => stickOf(ROTATE_HANDLE_NAME)).not.toBeNull();
    expectStick(ROTATE_HANDLE_NAME, { x: 0, y: -12.5 }, { x: 0, y: -27.5 });
  });

  it("[rotate.stick#wheel] the wheel handles' sticks run from (∓12.5, -12.5) to balls at (∓23.1, -23.1)", async () => {
    await showClickedStand();

    const [left, right] = WHEEL_HANDLE_NAMES;
    await expect.poll(() => stickOf(left) !== null && stickOf(right) !== null).toBe(true);
    expectStick(left, { x: -12.5, y: -12.5 }, { x: -23.1, y: -23.1 });
    expectStick(right, { x: 12.5, y: -12.5 }, { x: 23.1, y: -23.1 });
  });

  it("[rotate.stick#terrain] a house's rotate handle stick runs from (0, 51) to its ball at (0, 66)", async () => {
    await show({
      ...tableWith(),
      terrain: [
        { id: HOUSE, kind: "house", position: { x: 0, y: 0 }, facing: 0, size: { type: "model" } },
      ],
    });
    await expect.poll(() => getScene()?.getObjectByName(`terrain-pick:${HOUSE}`)).toBeTruthy();
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Terrain" }));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);

    await clickAt({ x: 0, y: 0 });

    await expect.poll(() => stickOf(TERRAIN_ROTATE_HANDLE_NAME)).not.toBeNull();
    expectStick(TERRAIN_ROTATE_HANDLE_NAME, { x: 0, y: 51 }, { x: 0, y: 66 });
  });
});
