import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf, selectedStands } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const RANK = "rank-00000000000000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const REAR_LEFT: TablePoint = { x: -23.1, y: -23.1 };
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };

/** The rank of `state.wheel-units#right`: 3 files of 25 × 25 mm stands `A`, `B` and `C`. */
function rank(): GameState {
  const unit = unitOf(RANK, [A, B, C], { type: "close-order", files: 3 });
  const members = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25), standAt(C, SQUARE_25, 50)];
  return tableWithUnits({ unit, stands: members });
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

/** The facing the stand is drawn at, in tenths of a degree (0 to 3599). */
function drawnFacing(id: string): number {
  const rotationY = getScene()?.getObjectByName(`stand:${id}`)?.rotation.y ?? Number.NaN;
  return (Math.round((-rotationY * 1800) / Math.PI) + 3600) % 3600;
}

function drawnAt(id: string): TablePoint {
  const at = getScene()?.getObjectByName(`stand:${id}`)?.position;
  return { x: Math.round(at?.x ?? Number.NaN), y: Math.round(-(at?.z ?? Number.NaN)) };
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

describe("dragging a wheel handle", () => {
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

  function placed(...ids: string[]) {
    return ids.map((id) => {
      const found = store.getState().stands.find((stand) => stand.id === id);
      return found === undefined ? null : { ...found.position, facing: found.facing };
    });
  }

  function lastCommand(): Command | undefined {
    return store.getHistory().commands.at(-1);
  }

  /** Clicks the stand and waits for the wheel handles. */
  async function select(id: string) {
    const at = store.getState().stands.find((stand) => stand.id === id)?.position;
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, at ?? EMPTY_TABLE),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => getScene()?.getObjectByName("wheel-handle:left")?.visible).toBe(true);
  }

  /** Presses the left button over the wheel handle at `handle` and moves to over `point`. */
  async function wheelTowards(handle: TablePoint, point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, handle), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, point) },
    ]);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[wheel.swing#right] dragging the rear-left handle applies one units.wheel about the right pivot", async () => {
    await show(rank());
    await select(A);

    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(lastCommand()).toEqual({
      type: "units.wheel",
      args: { unitIds: [RANK], pivot: "right", turn: 900 },
    });
    expect(placed(A, B, C)).toEqual([
      { x: 50, y: 75, facing: 900 },
      { x: 50, y: 50, facing: 900 },
      { x: 50, y: 25, facing: 900 },
    ]);
  });

  it("[wheel.release#escape] Escape restores the rank and keeps the selection", async () => {
    await show(rank());
    await select(A);
    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });
    await expect.poll(() => drawnFacing(A)).toBe(900);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    await expect
      .poll(() => [A, B, C].map((id) => ({ ...drawnAt(id), facing: drawnFacing(id) })))
      .toEqual([
        { x: 0, y: 0, facing: 0 },
        { x: 25, y: 0, facing: 0 },
        { x: 50, y: 0, facing: 0 },
      ]);
    expect(commandCount()).toBe(0);
    expect(selectedStands()).toEqual([A, B, C]);
  });

  it("[wheel.release#cursor] the cursor goes grab, grabbing, default", async () => {
    await show(createNewGame());
    await select(store.getState().stands[0]?.id ?? "");
    const target = canvasElement();
    const rearRight = pixelOf(view, { x: 23.1, y: -23.1 });
    const seen: string[] = [];

    await userEvent.pointer({ target, coords: rearRight });
    seen.push(cursor());
    await userEvent.pointer([
      { target, coords: rearRight, keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: -20, y: 60 }) },
    ]);
    seen.push(cursor());
    await userEvent.pointer({ target, coords: pixelOf(view, EMPTY_TABLE) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    seen.push(cursor());

    expect(seen).toEqual(["grab", "grabbing", "default"]);
  });
});
