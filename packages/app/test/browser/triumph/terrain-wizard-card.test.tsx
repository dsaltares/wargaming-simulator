import { createGameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import type { CardBox } from "#/logic/triumph/terrain-card-data.ts";
import { boxRect } from "#/logic/triumph/terrain-cards.ts";
import { type LaidOutPiece, layOut } from "#/logic/triumph/terrain-layout.ts";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import {
  LAYOUT_FAILED_TEXT,
  outlinePoints,
  REPLACES_TEXT,
} from "#/shell/triumph/terrain-card-step.tsx";
import { TerrainWizardDialog } from "#/shell/triumph/terrain-wizard-dialog.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const PLAYER_A = "Player 1 (far edge)";
const PLAYER_B = "Player 2 (near edge)";

const POND: TerrainPiece = {
  id: "PoNDAq8_Pw3rTz-k7Ld5x",
  kind: "pond",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 200, depth: 150 },
};

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const button = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
const text = (line: string) => wizard().getByText(line, { exact: true });

function newTriumphGame(...terrain: TerrainPiece[]): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  return { ...game, terrain };
}

/** A random source whose first draws give the faces in order, each roll followed by its seed, then count up. */
function scriptedThenCounting(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  let count = 0;
  return () => queue.shift() ?? (count++ * 2654435761) % 2 ** 32;
}

function currentStep(): string | undefined {
  return wizard()
    .getByRole("listitem")
    .elements()
    .find((item) => item.getAttribute("aria-current") === "step")
    ?.textContent?.trim();
}

async function choose(label: string, option: string) {
  await userEvent.click(wizard().getByLabelText(label, { exact: true }));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(wizard().getByLabelText(label, { exact: true })).toHaveTextContent(option);
}

async function chooseFor(group: string, label: string, option: string) {
  const field = player(group).getByLabelText(label, { exact: true });
  await userEvent.click(field);
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(field).toHaveTextContent(option);
}

/** Rolls through to "Pieces" on `topography`, the terrain score rolled as the third roll. */
async function rollToPieces(topography: string) {
  await userEvent.click(player(PLAYER_A).getByRole("checkbox", { name: topography, exact: true }));
  await userEvent.click(player(PLAYER_B).getByRole("checkbox", { name: "Dry", exact: true }));
  for (const step of ["2. Tactical advantage", "3. Terrain score", "4. Pieces"]) {
    await userEvent.click(button("Roll"));
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe(step);
  }
}

/** On a Forest battlefield at 3: Marsh, Marsh and Woods, then on to "Card". */
async function forestToCard() {
  await rollToPieces("Forest");
  await choose("Piece 1 type", "Marsh");
  await choose("Piece 2 type", "Marsh");
  await choose("Piece 3 type", "Woods");
  await userEvent.click(button("Next"));
  await expect.poll(currentStep).toBe("5. Card");
}

/** On a Forest battlefield at 8: five Small Woods, then on to "Card". */
async function fiveWoodsToCard() {
  await rollToPieces("Forest");
  for (const number of [1, 2, 3, 4, 5]) {
    await choose(`Piece ${number} type`, "Woods");
  }
  await userEvent.click(button("Next"));
  await expect.poll(currentStep).toBe("5. Card");
}

type Drawn = { piece: string | null; kind: string | null; points: string };

/** The pieces drawn over the card, in order. */
function drawnPieces(): Drawn[] {
  const groups = wizard().element().querySelectorAll("[data-piece]");
  return Array.from(groups, (group) => ({
    piece: group.getAttribute("data-piece"),
    kind: group.getAttribute("data-kind"),
    points: group.querySelector("polygon")?.getAttribute("points") ?? "",
  }));
}

function centre(points: string): PlanePoint {
  const all = points.split(" ").map((pair) => {
    const [x, y] = pair.split(",").map(Number);
    return { x: x ?? 0, y: y ?? 0 };
  });
  const sum = all.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / all.length, y: sum.y / all.length };
}

/** The box each drawn piece's centre is in. */
function pieceBoxes(): (CardBox | undefined)[] {
  const boxes: CardBox[] = ["NW", "N", "NE", "SW", "S", "SE"];
  return drawnPieces().map(({ points }) => {
    const { x, y } = centre(points);
    return boxes.find((box) => {
      const rect = boxRect(box);
      return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
    });
  });
}

describe('the "Set up battle" wizard\'s step "Card"', () => {
  let store: AppStore;

  async function show(game: GameState, random: () => number) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
    await expect.element(wizard()).toBeVisible();
  }

  it("[tgen.card#turn] Draw a card with 1 and 1 lays 1, 2 and 3 out in NW, NE and S, then in SE, SW and N after turning and laying out again", async () => {
    await show(newTriumphGame(), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await forestToCard();
    await expect.element(button("Place terrain")).toBeDisabled();
    expect(text(REPLACES_TEXT).elements()).toEqual([]);
    const before = store.getHistory().commands.length;

    await userEvent.click(button("Draw a card"));
    await expect.element(wizard().getByText("Card 1", { exact: true })).toBeVisible();
    expect(button("Draw a card").elements()).toEqual([]);
    expect(drawnPieces().map(({ piece }) => piece)).toEqual(["1", "2", "3"]);
    expect(pieceBoxes()).toEqual(["NW", "NE", "S"]);
    await expect
      .element(text("Player 1 may turn the card, to choose their base edge."))
      .toBeVisible();
    await expect.element(button("Place terrain")).toBeEnabled();

    await userEvent.click(button("Turn the card"));
    await expect.poll(pieceBoxes).toEqual(["SE", "SW", "N"]);
    const turned = drawnPieces();

    await userEvent.click(button("Lay out again"));
    await expect.poll(drawnPieces).not.toEqual(turned);
    expect(pieceBoxes()).toEqual(["SE", "SW", "N"]);

    expect(
      store
        .getHistory()
        .commands.slice(before)
        .map(({ type }) => type),
    ).toEqual(["dice.roll"]);
  });

  it("[tgen.card#turn] the card drawn becomes the Terrain card dialog's current card", async () => {
    await show(newTriumphGame(), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await forestToCard();
    await userEvent.click(button("Draw a card"));
    await userEvent.click(button("Turn the card"));
    await userEvent.click(button("Cancel"));

    await chooseToolbarItem(page, "Game", "Table", "Terrain card…");

    const card = page.getByRole("dialog", { name: "Terrain card" });
    await expect.element(card.getByRole("img")).toHaveAccessibleName(/^Terrain card 1, turned\./);
  });

  it("[tgen.card#turn] Back keeps the card, and Next lays the changed pieces out on it", async () => {
    await show(newTriumphGame(), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await forestToCard();
    await userEvent.click(button("Draw a card"));
    const rolls = store.getState().rolls.length;

    await userEvent.click(button("Back"));
    await expect.poll(currentStep).toBe("4. Pieces");
    await choose("Piece 2 type", "Woods");
    await userEvent.click(button("Next"));

    await expect.poll(currentStep).toBe("5. Card");
    await expect.element(wizard().getByText("Card 1", { exact: true })).toBeVisible();
    expect(drawnPieces().map(({ kind }) => kind)).toEqual(["marsh", "wood", "wood"]);
    expect(pieceBoxes()).toEqual(["NW", "NE", "S"]);
    expect(store.getState().rolls).toHaveLength(rolls);
  });

  it("[tgen.place#one-step] Place terrain replaces a pond with the three pieces and the coast as shown, in one undo step", async () => {
    await show(newTriumphGame(POND), scriptedThenCounting([1, 6], [2, 1], [2, 3]));
    await rollToPieces("Delta");
    await userEvent.click(button("Pick for me"));
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("5. Card");
    await expect.element(text(REPLACES_TEXT)).toBeVisible();
    await userEvent.click(button("Draw a card"));
    await expect.poll(() => drawnPieces().length).toBe(4);
    const shown = drawnPieces();
    const before = store.getHistory().commands.length;

    await userEvent.click(button("Place terrain"));

    await expect.element(wizard()).not.toBeInTheDocument();
    expect(
      store
        .getHistory()
        .commands.slice(before)
        .map(({ type }) => type),
    ).toEqual(["battle.set", "terrain.set"]);
    const placed = store.getState().terrain;
    expect(placed.map((piece) => ({ kind: piece.kind, points: outlinePoints(piece) }))).toEqual(
      shown.map(({ kind, points }) => ({ kind, points })),
    );
    expect(shown.map(({ piece }) => piece)).toEqual(["1", "2", "3", "coast"]);
    expect(placed.map(({ id }) => id)).not.toContain(POND.id);
    await expect
      .element(page.getByRole("toolbar").getByRole("button", { name: /^Terrain/ }))
      .toHaveAttribute("aria-pressed", "false");

    store.undo();
    expect(store.getState().terrain).toEqual([POND]);
  });

  it("[tgen.deploy#start] after maneuver ratings of 1 and 2 and the dice 1 and 4, Place terrain starts the deployment at Player 1's camp", async () => {
    await show(newTriumphGame(), scriptedThenCounting([1, 6], [1, 4], [2, 3]));
    await chooseFor(PLAYER_A, "Maneuver rating", "1");
    await chooseFor(PLAYER_B, "Maneuver rating", "2");
    await rollToPieces("Delta");
    await userEvent.click(button("Pick for me"));
    await userEvent.click(button("Next"));
    await userEvent.click(button("Draw a card"));
    const before = store.getHistory().commands.length;

    await userEvent.click(button("Place terrain"));

    await expect.element(wizard()).not.toBeInTheDocument();
    const applied = store.getHistory().commands.slice(before);
    expect(applied.map(({ type }) => type)).toEqual(["battle.set", "terrain.set"]);
    expect(applied[0]?.args).toEqual({
      battle: { advantage: "b", flankMarches: ["a"], lateCamps: [], step: "first-camp" },
    });
    const card = page.getByRole("region", { name: "Deployment" });
    await expect.element(card.getByText("Step 1 of 6")).toBeVisible();
    await expect.element(card.getByText("Player 1: camp")).toBeVisible();

    store.undo();
    expect(store.getState().terrain).toEqual([]);
    await expect.element(card).toBeVisible();
    store.undo();
    await expect.element(card).not.toBeInTheDocument();
  });

  it("[tgen.layout#half-discs] on card 1, pieces 1 and 5 are half ovals on the table edge and the others blobs, turned or not and laid out again", async () => {
    await resetTheme();
    const layouts: LaidOutPiece[][] = [];
    await render(
      <TerrainWizardDialog
        open
        onOpenChange={() => {}}
        store={createGameStore(newTriumphGame())}
        random={scriptedThenCounting([1, 6], [2, 1], [4, 4], [1, 1])}
        cards={createTerrainCardStore()}
        modes={{
          terrain: createTerrainStore(),
          selection: { dispatch: () => {} },
          measure: { dispatch: () => {} },
        }}
        layOut={(card, pieces, source) => {
          const laid = layOut(card, pieces, source);
          layouts.push(laid ?? []);
          return laid;
        }}
      />,
    );
    await fiveWoodsToCard();
    const shown = () => {
      const last = layouts.at(-1) ?? [];
      expect(drawnPieces().map(({ points }) => points)).toEqual(last.map(outlinePoints));
      return last;
    };

    await userEvent.click(button("Draw a card"));
    await expect.element(wizard().getByText("Card 1", { exact: true })).toBeVisible();
    expectHalfDiscs(shown(), { facing: 900, x: -480 }, { facing: 0, y: -320 });

    await userEvent.click(button("Turn the card"));
    await expect.poll(() => layouts.length).toBe(2);
    expectHalfDiscs(shown(), { facing: 2700, x: 480 }, { facing: 1800, y: 320 });

    await userEvent.click(button("Lay out again"));
    await expect.poll(() => layouts.length).toBe(3);
    expectHalfDiscs(shown(), { facing: 2700, x: 480 }, { facing: 1800, y: 320 });
  });

  it("[tgen.place#one-step] a failed layout reads its message and can't be placed; Lay out again and Turn the card still work", async () => {
    await resetTheme();
    const game = createGameStore(newTriumphGame());
    let fails = true;
    const random = scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]);
    await render(
      <TerrainWizardDialog
        open
        onOpenChange={() => {}}
        store={game}
        random={random}
        cards={createTerrainCardStore()}
        modes={{
          terrain: createTerrainStore(),
          selection: { dispatch: () => {} },
          measure: { dispatch: () => {} },
        }}
        layOut={(card, pieces, source) => (fails ? null : layOut(card, pieces, source))}
      />,
    );
    await forestToCard();

    await userEvent.click(button("Draw a card"));
    await expect.element(text(LAYOUT_FAILED_TEXT)).toBeVisible();
    await expect.element(button("Place terrain")).toBeDisabled();
    expect(drawnPieces()).toEqual([]);

    await userEvent.click(button("Turn the card"));
    await expect.element(text(LAYOUT_FAILED_TEXT)).toBeVisible();
    fails = false;
    await userEvent.click(button("Lay out again"));
    await expect.poll(() => drawnPieces().length).toBe(3);
    expect(text(LAYOUT_FAILED_TEXT).elements()).toEqual([]);
    await expect.element(button("Place terrain")).toBeEnabled();
  });
});

type FlatSide = { facing: number; x?: number; y?: number };

/** Pieces 1 and 5 are half ovals with the flat side given, the table edge, and 2, 3 and 4 blobs. */
function expectHalfDiscs(laid: readonly LaidOutPiece[], first: FlatSide, fifth: FlatSide) {
  expect(laid).toHaveLength(5);
  const halves = laid.filter((_, index) => index === 0 || index === 4);
  for (const [index, piece] of halves.entries()) {
    const side = index === 0 ? first : fifth;
    expect(piece).toMatchObject({ facing: side.facing, size: { outline: "half-oval" } });
    expectFlatOn(piece, side);
  }
  for (const piece of laid.slice(1, 4)) {
    expect(piece.size).toMatchObject({ outline: expect.stringMatching(/^blob-[123]$/) });
  }
}

/** The outline reaches x (or y) and no further, along a straight side of two points or more. */
function expectFlatOn(piece: LaidOutPiece, { x, y }: FlatSide) {
  const points = outlinePoints(piece)
    .split(" ")
    .map((pair) => pair.split(",").map(Number) as [number, number]);
  const axis = x === undefined ? 1 : 0;
  const edge = (x ?? y) as number;
  const values = points.map((point) => point[axis]);
  const beyond = edge < 0 ? Math.min(...values) : Math.max(...values);
  expect(beyond).toBe(edge);
  expect(values.filter((value) => value === edge).length).toBeGreaterThanOrEqual(2);
}
