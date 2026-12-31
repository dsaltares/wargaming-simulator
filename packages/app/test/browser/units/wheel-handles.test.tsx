import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { type Camera, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  selectedStands,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const S5 = REGIMENT_STAND_IDS[4] ?? "";
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };

/** The units `U1` and `U2` of `state.wheel-frame#group`: two ranks of three, 100 mm apart. */
function line(): GameState {
  const files = { type: "close-order", files: 3 } as const;
  const rank = (name: string, x: number) =>
    [0, 25, 50].map((dx, index) =>
      standAt(`stand-${name}-${index}`.padEnd(21, "0"), SQUARE_25, x + dx),
    );
  const unit = (name: string, stands: Stand[]) =>
    unitOf(
      `unit-${name}`.padEnd(21, "0"),
      stands.map(({ id }) => id),
      files,
    );
  const u1 = rank("U1", 0);
  const u2 = rank("U2", 100);
  return tableWithUnits({ unit: unit("U1", u1), stands: u1 }, { unit: unit("U2", u2), stands: u2 });
}

/** The centre of each wheel handle drawn, left first. */
function wheelHandles(): TablePoint[] {
  return ["wheel-handle:left", "wheel-handle:right"].flatMap((name) => {
    const object = getScene()?.getObjectByName(name);
    if (object?.visible !== true) {
      return [];
    }
    const at = object.getWorldPosition(new Vector3());
    return [{ x: at.x, y: -at.z }];
  });
}

function rotateHandleCentre(): TablePoint | null {
  const object = getScene()?.getObjectByName("rotate-handle");
  if (object?.visible !== true) {
    return null;
  }
  const at = object.getWorldPosition(new Vector3());
  return { x: at.x, y: -at.z };
}

function offFrom(point: TablePoint | null | undefined, expected: TablePoint): number {
  return point === null || point === undefined
    ? Number.POSITIVE_INFINITY
    : Math.hypot(point.x - expected.x, point.y - expected.y);
}

function expectHandlesAt(left: TablePoint, right: TablePoint) {
  const [drawnLeft, drawnRight, ...more] = wheelHandles();
  expect(more).toEqual([]);
  expect(offFrom(drawnLeft, left)).toBeLessThanOrEqual(0.5);
  expect(offFrom(drawnRight, right)).toBeLessThanOrEqual(0.5);
}

describe("the wheel handles", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function positionOf(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  async function clickOn(id: string, modifier?: "Shift" | "Alt") {
    if (modifier !== undefined) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    const coords = pixelOf(view, positionOf(id));
    await userEvent.pointer({ target: canvasElement(), coords, keys: "[MouseLeft]" });
    if (modifier !== undefined) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}{/Alt}");
  });

  it("[wheel.handles#stand] a one-stand unit has wheel handles at (±23.1, -23.1) and the rotate handle at (0, -27.5)", async () => {
    await show(createNewGame());

    await clickOn(store.getState().stands[0]?.id ?? "");

    await expect.poll(() => wheelHandles().length).toBe(2);
    expectHandlesAt({ x: -23.1, y: -23.1 }, { x: 23.1, y: -23.1 });
    expect(offFrom(rotateHandleCentre(), { x: 0, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#regiment] the 7-stand regiment has wheel handles at (-23.1, -73.1) and (73.1, -73.1)", async () => {
    await show(regimentOfSeven());

    await clickOn(S5);

    await expect.poll(() => wheelHandles().length).toBe(2);
    expectHandlesAt({ x: -23.1, y: -73.1 }, { x: 73.1, y: -73.1 });
  });

  it("[wheel.handles#group] a line of two units has two wheel handles and the rotate handle at (75, -27.5)", async () => {
    const game = line();
    await show(game);
    const [u1, u2] = game.units;

    await clickOn(u1?.standIds[0] ?? "");
    await clickOn(u2?.standIds[0] ?? "", "Shift");
    await frames(2);

    expect(selectedStands()).toHaveLength(6);
    await expect.poll(() => wheelHandles().length).toBe(2);
    expectHandlesAt({ x: -23.1, y: -23.1 }, { x: 173.1, y: -23.1 });
    expect(offFrom(rotateHandleCentre(), { x: 75, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#mixed] units facing different ways show no wheel handles", async () => {
    await show(tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200, 0, 900)));

    await clickOn(A);
    await expect.poll(() => wheelHandles().length).toBe(2);

    await clickOn(B, "Shift");
    await frames(2);

    expect(selectedStands()).toEqual([A, B]);
    await expect.poll(() => wheelHandles().length).toBe(0);
  });

  it("[wheel.handles#stands] an Alt-selected stand shows no wheel handle but its rotate handle", async () => {
    const unit = unitOf("skirmish-0000000000000", [A, B]);
    await show(
      tableWithUnits({ unit, stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 100)] }),
    );

    await clickOn(A, "Alt");
    await expect.poll(rotateHandleCentre).not.toBeNull();
    await frames(2);

    expect(selectedStands()).toEqual([A]);
    expect(wheelHandles()).toEqual([]);
    expect(offFrom(rotateHandleCentre(), { x: 0, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#paused] the Ruler hides the wheel handles until it is turned off", async () => {
    await show(createNewGame());
    await clickOn(store.getState().stands[0]?.id ?? "");
    await expect.poll(() => wheelHandles().length).toBe(2);

    await userEvent.keyboard("{KeyM}");
    expect(window.__wargaming?.getMeasurement()?.tool).toBe("ruler");

    await expect.poll(() => wheelHandles().length).toBe(0);

    await userEvent.keyboard("{KeyM}");

    await expect.poll(() => wheelHandles().length).toBe(2);
    expectHandlesAt({ x: -23.1, y: -23.1 }, { x: 23.1, y: -23.1 });
  });
});
