import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const O = "L1ooseXq8_Pw3rTz-k7L5";
const X = "B1astXXq8_Pw3rTz-k7L5";
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };

/** The game of `loose.select#click`, with `O` numbered 2. */
function hoverGame(): GameState {
  const looseTokens: LooseToken[] = [
    { id: O, kind: "objective", position: { x: 200, y: 0 }, number: 2 },
    { id: X, kind: "blast", position: { x: -200, y: 0 } },
  ];
  return { ...createNewGame(), looseTokens };
}

function label(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-testid="loose-label"]');
  if (element === null) {
    throw new Error("No loose label mounted");
  }
  return element;
}

/** The label's text while it is shown, or null while it is hidden. */
function shownLabel(): string | null {
  return label().hidden ? null : label().textContent;
}

function unitLabelShown(): boolean {
  return !(document.querySelector<HTMLElement>('[data-testid="unit-label"]')?.hidden ?? true);
}

describe("the loose token label", () => {
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    await render(<App store={createAppStore(game)} />);
    view = await mountedCamera();
    for (const { id } of game.looseTokens ?? []) {
      await expect.poll(() => getScene()?.getObjectByName(`loose:${id}`)).toBeTruthy();
    }
  }

  async function pointAt(point: TablePoint) {
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, point) });
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[loose.label#hover] names the hovered token, then hides over empty table", async () => {
    await show(hoverGame());
    const seen: (string | null)[] = [];

    await pointAt({ x: 200, y: 0 });
    await expect.poll(shownLabel).toBe("Objective 2");
    seen.push(shownLabel());
    await pointAt({ x: -200, y: 0 });
    await expect.poll(shownLabel).toBe("Blast");
    seen.push(shownLabel());
    await pointAt(EMPTY_TABLE);
    await expect.poll(shownLabel).toBeNull();
    seen.push(shownLabel());

    expect(seen).toEqual(["Objective 2", "Blast", null]);
  });

  it("[loose.label#hover] the label is centred over the token on screen", async () => {
    await show(hoverGame());

    await pointAt({ x: 210, y: 5 });
    await expect.poll(shownLabel).toBe("Objective 2");

    const box = label().getBoundingClientRect();
    const canvas = canvasElement().getBoundingClientRect();
    const centre = pixelOf(view, { x: 200, y: 0 });
    expect(box.left + box.width / 2 - canvas.left).toBeCloseTo(centre.x, 0);
    expect(box.top + box.height / 2 - canvas.top).toBeCloseTo(centre.y, 0);
  });

  it("[loose.label#hover] a stand over a token shows the unit label instead", async () => {
    await show({
      ...createNewGame(),
      looseTokens: [{ id: O, kind: "objective", position: { x: 0, y: 0 } }],
    });

    await pointAt({ x: 0, y: 0 });
    await expect.poll(unitLabelShown).toBe(true);

    expect(shownLabel()).toBeNull();
  });
});
