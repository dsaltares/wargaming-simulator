import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { Box3, type Mesh, type MeshBasicMaterial, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { getScene } from "#/renderer/scene-access.ts";
import {
  CARD_MARKER_PREFIX,
  CARD_NUMBER_PREFIX,
  TERRAIN_CARD_NAME,
} from "#/renderer/triumph/terrain-card-layer.tsx";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const dialog = () => page.getByRole("dialog", { name: "Terrain card" });
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });
const showOnTable = () => dialog().getByRole("checkbox", { name: "Show on the table" });

type PlanRect = { minX: number; maxX: number; minY: number; maxY: number };

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

/** Dice that show 1 and 1: card 1. */
function oneAndOne(): () => number {
  const queue = [0, 0, 7];
  return () => queue.shift() ?? 0;
}

const cardGroup = (): Object3D | undefined => getScene()?.getObjectByName(TERRAIN_CARD_NAME);

/** Where the named object lies on the table, in table mm: x to the right, y to the far edge. */
function planRect(name: string): PlanRect {
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No ${name} in the scene`);
  }
  const box = new Box3().setFromObject(object);
  return { minX: box.min.x, maxX: box.max.x, minY: -box.max.z, maxY: -box.min.z };
}

/** The lowest render order of the stand outlines, which test no depth and must draw over the card. */
const FIRST_OUTLINE_ORDER = 0.5;

/** Every mesh of the card: whether it is in the opaque pass, and its render order. */
function cardPasses(): { transparent: boolean; renderOrder: number }[] {
  const found: { transparent: boolean; renderOrder: number }[] = [];
  cardGroup()?.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.isMesh) {
      const material = mesh.material as MeshBasicMaterial;
      found.push({ transparent: material.transparent, renderOrder: mesh.renderOrder });
    }
  });
  return found;
}

const centre = (rect: PlanRect) => ({
  x: (rect.minX + rect.maxX) / 2,
  y: (rect.minY + rect.maxY) / 2,
});

/** The plan point drawn at the number's texture corner `(u, v)`. */
function numberCorner(number: number, u: number, v: number): { x: number; y: number } {
  const mesh = getScene()?.getObjectByName(`${CARD_NUMBER_PREFIX}${number}`) as Mesh;
  const uvs = mesh.geometry.getAttribute("uv");
  const positions = mesh.geometry.getAttribute("position");
  for (let i = 0; i < uvs.count; i++) {
    if (uvs.getX(i) === u && uvs.getY(i) === v) {
      return { x: positions.getX(i), y: -positions.getZ(i) };
    }
  }
  throw new Error(`No corner (${u}, ${v})`);
}

describe("a terrain card on the table", () => {
  let store: AppStore;
  let applied: Command[];

  async function showCardOne() {
    await resetTheme();
    store = createAppStore(newTriumphGame());
    await render(<App store={store} random={oneAndOne()} prefersReducedMotion={() => true} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Table", "Terrain card…");
    await userEvent.click(dialogButton("Draw a card"));
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  it("[card.overlay#markers] draws marker 1's flat side on x = -480 centred at y = 160, marker 2 at (220, 60), marker 3 at (-100, -60), and is gone once unchecked; no command is applied", async () => {
    await showCardOne();
    const steps = store.getHistory().commands.length;

    await userEvent.click(showOnTable());

    await expect.poll(() => cardGroup()).toBeDefined();
    const one = planRect(`${CARD_MARKER_PREFIX}1`);
    expect(one.minX).toBeCloseTo(-480, 0);
    expect(Math.abs(centre(one).y - 160)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}2`)).x - 220)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}2`)).y - 60)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}3`)).x + 100)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}3`)).y + 60)).toBeLessThan(0.5);
    expect(cardPasses().length).toBeGreaterThan(0);
    for (const pass of cardPasses()) {
      expect(pass.transparent).toBe(false);
      expect(pass.renderOrder).toBeLessThan(FIRST_OUTLINE_ORDER);
    }

    await userEvent.click(showOnTable());

    await expect.poll(() => cardGroup()).toBeUndefined();
    expect(applied).toEqual([]);
    expect(store.getHistory().commands).toHaveLength(steps);
  });

  it("[card.overlay#markers] turned, follows the card at once: marker 1's flat side on x = 480 centred at y = -160, its numbers upright from the near edge", async () => {
    await showCardOne();
    await userEvent.click(showOnTable());
    await expect.poll(() => cardGroup()).toBeDefined();

    await userEvent.click(dialogButton("Turn the card"));

    await expect.poll(() => cardGroup()?.userData.card).toEqual({ number: 1, turned: true });
    const one = planRect(`${CARD_MARKER_PREFIX}1`);
    expect(one.maxX).toBeCloseTo(480, 0);
    expect(Math.abs(centre(one).y + 160)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}2`)).x + 220)).toBeLessThan(0.5);
    expect(Math.abs(centre(planRect(`${CARD_MARKER_PREFIX}3`)).y - 60)).toBeLessThan(0.5);
    for (const number of [1, 2, 3, 4, 5, 6]) {
      const bottomLeft = numberCorner(number, 0, 0);
      const topRight = numberCorner(number, 1, 1);
      expect(topRight.x).toBeGreaterThan(bottomLeft.x);
      expect(topRight.y).toBeGreaterThan(bottomLeft.y);
    }
    expect(applied).toEqual([]);
  });
});
