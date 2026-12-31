import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  standAt as placedStand,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const D = "stand-D-0000000000000";
const RECT_40 = { shape: "rect", width: 40, depth: 20 } as const;

/** `snap.contact#front`: `A` at (0, 0) facing 0, `B` at (0, 50) facing 1800 (front edge on y 40). */
function frontToFront(): GameState {
  return tableWith(placedStand(A, RECT_40, 0, 0), placedStand(B, RECT_40, 0, 50, 1800));
}

/** `snap.align#corner`: close-order `B` of three 40 × 20 mm stands, and `A` at (0, 200) facing 1800. */
function lineAndStand(): GameState {
  return tableWithUnits(
    {
      unit: unitOf("line-unit-0000000000", [B, C, D], { type: "close-order", files: 3 }),
      stands: [
        placedStand(B, RECT_40, -40),
        placedStand(C, RECT_40, 0),
        placedStand(D, RECT_40, 40),
      ],
    },
    { unit: unitOf("lone-unit-0000000000", [A]), stands: [placedStand(A, RECT_40, 0, 200, 1800)] },
  );
}

/** The contact line's ends, west end first; null when none is shown. */
function contactLine(): { from: TablePoint; to: TablePoint } | null {
  const contact = window.__wargaming?.getMoveFeedback()?.contact ?? null;
  if (contact === null) {
    return null;
  }
  const [from, to] = [contact.from, contact.to].sort((p, q) => p.x - q.x || p.y - q.y);
  return from === undefined || to === undefined ? null : { from, to };
}

/** Whether the `contact-line` object is in the scene. */
function contactLineDrawn(): boolean {
  return getScene()?.getObjectByName("contact-line") !== undefined;
}

describe("snapped drags", () => {
  let store: AppStore;
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, units?: "in" | "cm", snap?: boolean) {
    await resetTheme();
    if (units !== undefined) {
      localStorage.setItem("wargaming.units", `"${units}"`);
    }
    if (snap !== undefined) {
      localStorage.setItem("wargaming.snap", `${snap}`);
    }
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  afterEach(async () => {
    unsubscribe();
    await userEvent.keyboard("{/Control}{/Meta}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  function standAt(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  /** Where a stand is drawn: its `stand:<id>` object, as a table point. */
  function drawn(id: string): TablePoint {
    const object = getScene()?.getObjectByName(`stand:${id}`);
    if (object === undefined) {
      throw new Error(`No stand object for ${id}`);
    }
    return { x: object.position.x, y: -object.position.z };
  }

  /** How far a point is from where it should be, along the worse axis, in mm. */
  function offBy(actual: TablePoint, expected: TablePoint): number {
    return Math.max(Math.abs(actual.x - expected.x), Math.abs(actual.y - expected.y));
  }

  /** Presses the left button over a stand's centre and moves to the pixel over `to`. */
  async function grab(id: string, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

  async function drawnAt(id: string, expected: TablePoint) {
    await expect.poll(() => offBy(drawn(id), expected)).toBeLessThanOrEqual(0.1);
  }

  async function pointTo(to: TablePoint) {
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, to) });
  }

  /** Once the contact line is drawn: how far its worse end is from `from` and `to`, in mm. */
  async function contactOffBy(from: TablePoint, to: TablePoint): Promise<number> {
    await expect.poll(contactLineDrawn).toBe(true);
    const line = contactLine();
    return line === null
      ? Number.POSITIVE_INFINITY
      : Math.max(offBy(line.from, from), offBy(line.to, to));
  }

  /** Once the contact line is no longer drawn: what the move feedback reports for it. */
  async function contactOnceGone() {
    await expect.poll(contactLineDrawn).toBe(false);
    return contactLine();
  }

  it("[snap.contact-line#front] a contact line runs from (-20, 40) to (20, 40)", async () => {
    await show(frontToFront());

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 0, y: 30 });
    expect(await contactOffBy({ x: -20, y: 40 }, { x: 20, y: 40 })).toBeLessThanOrEqual(1);
  });

  it("[snap.contact-line#corner] only the shared stretch, from (-60, 10) to (-20, 10)", async () => {
    await show(lineAndStand());

    await grab(A, { x: -37, y: 23 });
    await drawnAt(A, { x: -40, y: 20 });
    expect(await contactOffBy({ x: -60, y: 10 }, { x: -20, y: 10 })).toBeLessThanOrEqual(1);
  });

  it("[snap.contact-line#gone] the line goes at (2, 24), comes back at (2, 27) and goes on release", async () => {
    await show(frontToFront());

    await grab(A, { x: 2, y: 27 });
    expect(await contactOffBy({ x: -20, y: 40 }, { x: 20, y: 40 })).toBeLessThanOrEqual(1);
    await pointTo({ x: 2, y: 24 });
    await drawnAt(A, { x: 2, y: 24 });
    expect(await contactOnceGone()).toBeNull();
    await pointTo({ x: 2, y: 27 });
    expect(await contactOffBy({ x: -20, y: 40 }, { x: 20, y: 40 })).toBeLessThanOrEqual(1);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(await contactOnceGone()).toBeNull();
  });

  it("[snap.contact-line#gone] the line goes on Escape", async () => {
    await show(frontToFront());

    await grab(A, { x: 2, y: 27 });
    expect(await contactOffBy({ x: -20, y: 40 }, { x: 20, y: 40 })).toBeLessThanOrEqual(1);
    await userEvent.keyboard("{Escape}");
    expect(await contactOnceGone()).toBeNull();
    expect(applied).toEqual([]);
  });

  it('[snap.release#move] the label reads 1.2" and one units.move by (0, 30) leaves A at (0, 30)', async () => {
    await show(frontToFront(), "in");

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 0, y: 30 });
    await expect.element(page.getByTestId("move-label")).toHaveTextContent('1.2"');
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(applied).toEqual([
      {
        type: "units.move",
        args: { unitIds: [store.getState().units[0]?.id], by: { x: 0, y: 30 } },
      },
    ]);
    expect(standAt(A)).toEqual({ x: 0, y: 30 });
    expect(store.getState().stands.find(({ id }) => id === A)?.facing).toBe(0);
  });

  it("[snap.skip#off] with the Snap toggle off, A ends at (2, 27)", async () => {
    await show(frontToFront(), undefined, false);
    await expect
      .element(page.getByRole("toolbar").getByRole("button", { name: "Snap", exact: true }))
      .toHaveAttribute("aria-pressed", "false");

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 2, y: 27 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(offBy(standAt(A), { x: 2, y: 27 })).toBeLessThanOrEqual(0.1);
  });

  it("[snap.skip#keys] Ctrl, then Cmd, held mid-drag skips the snap, read live", async () => {
    await show(frontToFront());

    await grab(A, { x: 2, y: 27 });
    await drawnAt(A, { x: 0, y: 30 });
    await userEvent.keyboard("{Control>}");
    await drawnAt(A, { x: 2, y: 27 });
    await userEvent.keyboard("{/Control}");
    await drawnAt(A, { x: 0, y: 30 });
    await userEvent.keyboard("{Meta>}");
    await drawnAt(A, { x: 2, y: 27 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Meta}");

    expect(applied).toEqual([
      {
        type: "units.move",
        args: { unitIds: [store.getState().units[0]?.id], by: { x: 2, y: 27 } },
      },
    ]);
  });
});
