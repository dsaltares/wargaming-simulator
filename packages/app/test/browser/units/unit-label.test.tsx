import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { DEFAULT_PLAYERS } from "@wargaming/core/model/players.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { type Camera, type Color, type Material, Mesh } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { chooseTheme, htmlIsDark, resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SKIRMISH_IDS = [1, 2, 3].map((n) => `K${n}`.padEnd(21, "X"));
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };

/** A skirmish unit with `chain` 25 and `spread` 229 of round 25 mm stands at the given xs. */
function skirmishers(name: string, ...xs: number[]): GameState {
  const stands = xs.map((x, index) => standAt(SKIRMISH_IDS[index] ?? "", ROUND_25, x));
  const formation = { type: "skirmish", chain: 25, spread: 229 } as const;
  const unit = unitOf(
    "SkirmishersXXXXXXXXXX",
    stands.map(({ id }) => id),
    formation,
    name,
  );
  return tableWithUnits({ unit, stands });
}

function label(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-testid="unit-label"]');
  if (element === null) {
    throw new Error("No unit label mounted");
  }
  return element;
}

/** The label's text while it is shown, or null while it is hidden. */
function shownLabel(): string | null {
  return label().hidden ? null : label().textContent;
}

/** Which of the stands have their warning outline drawn. */
function warned(...ids: string[]): string[] {
  return ids.filter((id) => getScene()?.getObjectByName(`stand-warning:${id}`)?.visible);
}

/** The colours of a stand's warning outline. */
function warningColours(id: string): string[] {
  const colours: string[] = [];
  getScene()
    ?.getObjectByName(`stand-warning:${id}`)
    ?.traverse((object) => {
      if (object instanceof Mesh) {
        const material = object.material as Material & { color: Color };
        colours.push(material.color.getHexString());
      }
    });
  return colours;
}

describe("the unit label and coherency warning", () => {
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

  async function pointAt(point: TablePoint) {
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, point) });
  }

  afterEach(async () => {
    // Leaves no button held for the next test.
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[unit.label#hover] the label reads the unit's name over its stand only", async () => {
    await show(createNewGame());
    const [stand] = store.getState().stands;

    await pointAt(stand?.position ?? { x: 0, y: 0 });
    await expect.poll(shownLabel).toBe("Unit 1 — Player 1");

    await pointAt(EMPTY_TABLE);
    await expect.poll(shownLabel).toBeNull();
  });

  it("[unit.label#hover] the label is centred over the unit's centre on screen", async () => {
    await show(skirmishers("Skinks", 0, 40, 80));

    await pointAt({ x: 0, y: 0 });
    await expect.poll(shownLabel).toBe("Skinks — Player 1");

    const box = label().getBoundingClientRect();
    const canvas = canvasElement().getBoundingClientRect();
    const centre = pixelOf(view, { x: 40, y: 0 });
    expect(box.left + box.width / 2 - canvas.left).toBeCloseTo(centre.x, 0);
    expect(box.top + box.height / 2 - canvas.top).toBeCloseTo(centre.y, 0);
  });

  it("[unit.label#incoherent] an out-of-coherency unit's label says so", async () => {
    await show(skirmishers("Skinks", 0, 40, 120));

    await pointAt({ x: 0, y: 0 });

    await expect.poll(shownLabel).toBe("Skinks — Player 1 — out of coherency");
  });

  it("[token.label#full] the label lists the unit's tokens and the stand's wounds", async () => {
    const game = createNewGame();
    const tokens: UnitToken[] = [
      { kind: "activated", count: 1 },
      { kind: "pinned", count: 2 },
    ];
    await show({
      ...game,
      stands: game.stands.map((stand) => ({ ...stand, wounds: 1 })),
      units: game.units.map((unit) => ({ ...unit, tokens })),
    });

    await pointAt({ x: 0, y: 0 });

    await expect.poll(shownLabel).toBe("Unit 1 — Player 1 · Activated · Pinned 2 · Wounds 1");
  });

  it("[token.label#incoherent] an out-of-coherency unit's tokens follow the warning", async () => {
    const game = skirmishers("Skinks", 0, 40, 120);
    await show({
      ...game,
      units: game.units.map((unit) => ({ ...unit, tokens: [{ kind: "fleeing", count: 1 }] })),
    });

    await pointAt({ x: 0, y: 0 });

    await expect.poll(shownLabel).toBe("Skinks — Player 1 — out of coherency · Fleeing");
  });

  it("[token.label#covered] the label lists the area tokens covering the stand", async () => {
    const game = createNewGame();
    const looseTokens: LooseToken[] = [
      { id: "B1astXXXXXXXXXXXXXXXX", kind: "blast", position: { x: 30, y: 0 }, number: 2 },
      { id: "ObjectiveXXXXXXXXXXXX", kind: "objective", position: { x: 0, y: -30 } },
      { id: "SmokeXXXXXXXXXXXXXXXX", kind: "smoke", position: { x: 0, y: 30 } },
    ];
    await show({
      ...game,
      units: game.units.map((unit) => ({ ...unit, tokens: [{ kind: "pinned", count: 2 }] })),
      looseTokens,
    });

    await pointAt({ x: 0, y: 0 });

    await expect
      .poll(shownLabel)
      .toBe("Unit 1 — Player 1 · Pinned 2 · Under Blast 2 · Under Smoke");
  });

  it("[unit.label#drag] no label is shown while a stand is dragged", async () => {
    await show(createNewGame());
    await pointAt({ x: 0, y: 0 });
    await expect.poll(shownLabel).toBe("Unit 1 — Player 1");

    await userEvent.pointer([
      { target: canvasElement(), coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target: canvasElement(), coords: pixelOf(view, { x: 100, y: 0 }) },
    ]);

    await expect.poll(shownLabel).toBeNull();
  });

  it("[unit.label#player] the label names the other player for their unit", async () => {
    const game = createNewGame();
    await show({
      ...game,
      players: DEFAULT_PLAYERS.map((player) =>
        player.seat === 2 ? { ...player, name: "Ann" } : player,
      ),
      units: game.units.map((unit) => ({ ...unit, player: 2 as const })),
    });

    await pointAt({ x: 0, y: 0 });

    await expect.poll(shownLabel).toBe("Unit 1 — Ann");
  });

  it("[unit.label#player] the label follows a handover and a rename under the pointer", async () => {
    await show(createNewGame());
    const unitIds = store.getState().units.map(({ id }) => id);
    await pointAt({ x: 0, y: 0 });
    await expect.poll(shownLabel).toBe("Unit 1 — Player 1");

    expect(store.dispatch({ type: "units.set-player", args: { unitIds, player: 2 } }).ok).toBe(
      true,
    );
    await expect.poll(shownLabel).toBe("Unit 1 — Player 2");

    const players = DEFAULT_PLAYERS.map((player) =>
      player.seat === 2 ? { ...player, name: "Ann" } : player,
    );
    expect(store.dispatch({ type: "players.set", args: { players } }).ok).toBe(true);
    await expect.poll(shownLabel).toBe("Unit 1 — Ann");
  });

  it("[unit.coherency-warning#outline] outlines follow the unit's coherency", async () => {
    await show(skirmishers("Skinks", 0, 40, 80));
    const third = SKIRMISH_IDS[2] ?? "";
    const moveThird = (x: number) =>
      store.dispatch({ type: "stand.move", args: { standId: third, to: { x, y: 0 } } });
    const seen: string[][] = [];

    await expect.poll(() => warned(...SKIRMISH_IDS)).toEqual([]);
    seen.push(warned(...SKIRMISH_IDS));
    expect(moveThird(300).ok).toBe(true);
    await expect.poll(() => warned(...SKIRMISH_IDS)).toHaveLength(3);
    seen.push(warned(...SKIRMISH_IDS));
    expect(moveThird(80).ok).toBe(true);
    await expect.poll(() => warned(...SKIRMISH_IDS)).toEqual([]);
    seen.push(warned(...SKIRMISH_IDS));

    expect(seen).toEqual([[], SKIRMISH_IDS, []]);
  });

  it("[unit.coherency-warning#outline] the outline is the same red in the dark theme", async () => {
    await show(skirmishers("Skinks", 0, 40, 300));
    const third = SKIRMISH_IDS[2] ?? "";
    await expect.poll(() => warned(third)).toEqual([third]);
    const inLight = warningColours(third);
    expect(inLight.length).toBeGreaterThan(0);

    await chooseTheme("dark");
    await expect.poll(htmlIsDark).toBe(true);
    await frames(2);

    expect(warningColours(third)).toEqual(inLight);
  });
});
