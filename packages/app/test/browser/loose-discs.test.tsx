import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { BridgeLooseDisc } from "#/shell/test-bridge-scene.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const OBJECTIVE_ID = "L1ooseXq8_Pw3rTz-k7L5";
const BLAST_ID = "B1astXXq8_Pw3rTz-k7L5";

const PROFILE_HILL: TerrainPiece = {
  id: "HiLLXq8_Pw3rTz-k7Ld5A",
  kind: "hill",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 400, depth: 400, height: 40 },
};

function withLoose(game: GameState, ...looseTokens: LooseToken[]): GameState {
  return { ...game, looseTokens };
}

function tenths(mm: number): number {
  return Math.round(mm * 10) / 10 + 0;
}

function drawnDiscs(): BridgeLooseDisc[] {
  return window.__wargaming?.getLooseDiscs() ?? [];
}

/** The drawn discs' token, kind, centre and diameter to 0.1 mm, and number shown. */
function drawnPlaces() {
  return drawnDiscs().map(({ id, kind, x, y, diameter, shown }) => ({
    id,
    kind,
    x: tenths(x),
    y: tenths(y),
    diameter: tenths(diameter),
    shown,
  }));
}

async function show(game: GameState): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} />);
  await mountedCamera();
  return store;
}

describe("loose token discs", () => {
  it("[loose.render#disc] draws a numbered objective at its position, 40 mm across, showing 2, then no number", async () => {
    const objective: LooseToken = {
      id: OBJECTIVE_ID,
      kind: "objective",
      position: { x: 200, y: 100 },
      number: 2,
    };
    const store = await show(withLoose(createNewGame(), objective));

    await expect
      .poll(drawnPlaces)
      .toEqual([{ id: OBJECTIVE_ID, kind: "objective", x: 200, y: 100, diameter: 40, shown: "2" }]);

    const result = store.dispatch({
      type: "loose.set-number",
      args: { tokenId: OBJECTIVE_ID, number: 0 },
    });
    expect(result.ok).toBe(true);
    await expect
      .poll(drawnPlaces)
      .toEqual([{ id: OBJECTIVE_ID, kind: "objective", x: 200, y: 100, diameter: 40, shown: "" }]);
  });

  it("[loose.render#slope] a token on the hill's slope sits at 20 and leans 33.7° toward +y", async () => {
    const blast: LooseToken = { id: BLAST_ID, kind: "blast", position: { x: 0, y: 170 } };
    await show({ ...withLoose(createNewGame(), blast), terrain: [PROFILE_HILL] });

    await expect.poll(() => drawnDiscs().length).toBe(1);
    const [disc] = drawnDiscs();
    expect(disc).toBeDefined();
    const { x, y, bottom, up } = disc as BridgeLooseDisc;
    expect(Math.abs(x)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(y - 170)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(bottom - 20)).toBeLessThanOrEqual(0.1);
    const lean = (Math.atan2(up.y, up.z) * 180) / Math.PI;
    expect(Math.abs(lean - 33.7)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(up.x)).toBeLessThan(1e-6);
  });

  it("[loose.render] lifts each later token in the list so stacked discs never z-fight", async () => {
    const objective: LooseToken = {
      id: OBJECTIVE_ID,
      kind: "objective",
      position: { x: 0, y: 300 },
    };
    const blast: LooseToken = { id: BLAST_ID, kind: "blast", position: { x: 0, y: 300 } };
    await show(withLoose(createNewGame(), objective, blast));

    await expect.poll(() => drawnDiscs().map(({ id }) => id)).toEqual([OBJECTIVE_ID, BLAST_ID]);
    const [first, second] = drawnDiscs().map(({ bottom }) => bottom);
    expect(first).toBeCloseTo(0, 6);
    expect(second).toBeCloseTo(0.02, 6);
  });
});
