import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Mesh, MeshStandardMaterial, Object3D } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

const A = "StandA_q8_Pw3rTz-k7Ld";
const B = "StandB_q8_Pw3rTz-k7Ld";
const SQUARE = { shape: "rect", width: 40, depth: 20 } as const;

/** Stand `A` of "Player 1" at (-100, 0) and stand `B` of "Player 2" at (100, 0). */
function twoPlayers(): GameState {
  const state = tableWith(standAt(A, SQUARE, -100), standAt(B, SQUARE, 100));
  const [first, second] = state.units;
  if (first === undefined || second === undefined) {
    throw new Error("Expected two units");
  }
  return { ...state, units: [first, { ...second, player: 2 }] };
}

function colourOf(object: Object3D | undefined): string | undefined {
  const material = (object as Mesh | undefined)?.material as MeshStandardMaterial | undefined;
  return material === undefined ? undefined : `#${material.color.getHexString()}`;
}

/** The colour of the stand's base, its parts other than the front marker. */
function baseColour(id: string): string | undefined {
  const parts: Object3D[] = [];
  getScene()
    ?.getObjectByName(`stand:${id}`)
    ?.traverse((part) => {
      if ((part as Mesh).isMesh && part.name !== `stand-front:${id}`) {
        parts.push(part);
      }
    });
  return parts.length === 0 ? undefined : colourOf(parts[0]);
}

function frontColour(id: string): string | undefined {
  return colourOf(getScene()?.getObjectByName(`stand-front:${id}`));
}

function unitIdOf(store: AppStore, standId: string): string {
  const unit = store.getState().units.find(({ standIds }) => standIds.includes(standId));
  return unit?.id ?? "";
}

describe("bases in the player's colour", () => {
  let store: AppStore;

  beforeEach(async () => {
    await resetTheme();
  });

  async function show(state: GameState) {
    store = createAppStore(state);
    await render(<App store={store} />);
    const firstId = state.stands[0]?.id ?? "";
    await expect.poll(() => baseColour(firstId), { timeout: 5000 }).toBeDefined();
  }

  it("[player.base-colour#both] each base in its player's colour, following a handover and an undo", async () => {
    await show(twoPlayers());
    await frames(1);

    expect(baseColour(A)).toBe("#d64545");
    expect(baseColour(B)).toBe("#3d6fd6");

    const result = store.dispatch({
      type: "units.set-player",
      args: { unitIds: [unitIdOf(store, A)], player: 2 },
    });
    expect(result.ok).toBe(true);
    await frames(1);
    expect(baseColour(A)).toBe("#3d6fd6");
    expect(baseColour(B)).toBe("#3d6fd6");

    store.undo();
    await frames(1);
    expect(baseColour(A)).toBe("#d64545");
  });

  it("[player.base-colour#both] a dragged base keeps its player's colour", async () => {
    await show(twoPlayers());
    const view = await mountedCamera();
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 100, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 200, y: 50 }) },
    ]);
    await frames(2);

    expect(baseColour(B)).toBe("#3d6fd6");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[player.base-colour#recolour] a new colour for Player 1 recolours the stand by the next frame", async () => {
    await show(createNewGame());
    const standId = store.getState().stands[0]?.id ?? "";

    const result = store.dispatch({
      type: "players.set",
      args: {
        players: [
          { seat: 1, name: "Player 1", colour: "green" },
          { seat: 2, name: "Player 2", colour: "blue" },
        ],
      },
    });
    expect(result.ok).toBe(true);
    await frames(1);

    expect(baseColour(standId)).toBe("#2f8f4e");
  });

  it("[player.marker#colour] the front markers of both players' stands are off-white", async () => {
    await show(twoPlayers());
    await frames(1);

    expect(frontColour(A)).toBe("#f4f1e8");
    expect(frontColour(B)).toBe("#f4f1e8");
  });
});
