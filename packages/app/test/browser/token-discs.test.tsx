import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { regimentOfSeven } from "@wargaming/core/test/fixtures.ts";
import { Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { tokenRow } from "#/logic/token-row.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { BridgeTokenDisc } from "#/shell/test-bridge-scene.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { frames, mountedCamera } from "./view-helpers.ts";

const ACTIVATED_AND_PINNED: UnitToken[] = [
  { kind: "activated", count: 1 },
  { kind: "pinned", count: 3 },
];

function withTokens(game: GameState, tokens: UnitToken[]): GameState {
  return { ...game, units: game.units.map((unit) => ({ ...unit, tokens })) };
}

/** The discs `tokenRow` places for every unit, as the bridge reports them, to 0.1 mm. */
function expectedDiscs(game: GameState): BridgeTokenDisc[] {
  return game.units.flatMap((unit) =>
    tokenRow(unit, game.stands).map(({ kind, count, x, y }) => ({
      unitId: unit.id,
      kind,
      x: tenths(x),
      y: tenths(y),
      shown: count > 1 ? String(count) : "",
    })),
  );
}

function tenths(mm: number): number {
  return Math.round(mm * 10) / 10 + 0;
}

function drawnDiscs(): BridgeTokenDisc[] {
  return (window.__wargaming?.getTokenDiscs() ?? []).map((disc) => ({
    ...disc,
    x: tenths(disc.x),
    y: tenths(disc.y),
  }));
}

async function show(game: GameState): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} />);
  await mountedCamera();
  return store;
}

describe("token discs", () => {
  it("[token.discs#row] draws the discs where tokenRow says, Pinned showing 3", async () => {
    const game = withTokens(createNewGame(), ACTIVATED_AND_PINNED);
    await show(game);

    await expect.poll(drawnDiscs).toEqual(expectedDiscs(game));
    const unitId = game.units[0]?.id ?? "";
    expect(drawnDiscs()).toEqual([
      { unitId, kind: "activated", x: -15, y: -30, shown: "" },
      { unitId, kind: "pinned", x: 15, y: -30, shown: "3" },
    ]);
    const pinned = getScene()?.getObjectByName(`token:${unitId}:pinned`);
    expect(pinned).toBeInstanceOf(Mesh);
    const size = new Vector3();
    if (pinned instanceof Mesh) {
      pinned.geometry.computeBoundingBox();
      pinned.geometry.boundingBox?.getSize(size);
    }
    expect({ across: tenths(size.x), thick: tenths(size.y) }).toEqual({ across: 25, thick: 2 });
  });

  it("[token.kinds#catalogue] draws Triumph!'s four kinds like the others", async () => {
    const tokens: UnitToken[] = [
      { kind: "supported", count: 1 },
      { kind: "screened", count: 1 },
      { kind: "garrisoned", count: 1 },
      { kind: "moved", count: 2 },
    ];
    const game = { ...withTokens(createNewGame(), tokens), game: "triumph" as const };
    await show(game);

    await expect.poll(drawnDiscs).toEqual(expectedDiscs(game));
    expect(drawnDiscs().map(({ kind, shown }) => [kind, shown])).toEqual([
      ["supported", ""],
      ["screened", ""],
      ["garrisoned", ""],
      ["moved", "2"],
    ]);
  });

  it("[token.discs#turned] draws the discs of a unit facing east beside its rear", async () => {
    const game = withTokens(createNewGame(), ACTIVATED_AND_PINNED);
    const turned = { ...game, stands: game.stands.map((stand) => ({ ...stand, facing: 900 })) };
    await show(turned);

    await expect.poll(drawnDiscs).toEqual(expectedDiscs(turned));
    expect(drawnDiscs().map(({ x, y }) => ({ x, y }))).toEqual([
      { x: -30, y: 15 },
      { x: -30, y: -15 },
    ]);
  });

  it("[token.discs#regiment] draws a regiment's disc behind its rear rank", async () => {
    const game = withTokens(regimentOfSeven(), [{ kind: "shaken", count: 1 }]);
    await show(game);

    await expect.poll(drawnDiscs).toEqual(expectedDiscs(game));
    expect(drawnDiscs().map(({ x, y }) => ({ x, y }))).toEqual([{ x: 25, y: -80 }]);
  });

  it("[token.discs] adds, counts and removes discs as the unit's tokens change", async () => {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    const store = await show(game);
    await frames(2);
    expect(drawnDiscs()).toEqual([]);

    const setToken = (kind: UnitToken["kind"], count: number) =>
      store.dispatch({ type: "unit.set-token", args: { unitId, kind, count } }).ok;
    expect(setToken("pinned", 2)).toBe(true);
    await expect.poll(drawnDiscs).toEqual(expectedDiscs(store.getState()));
    expect(drawnDiscs()).toEqual([{ unitId, kind: "pinned", x: 0, y: -30, shown: "2" }]);

    expect(setToken("pinned", 0)).toBe(true);
    await expect.poll(drawnDiscs).toEqual([]);
  });
});
