import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CardSide, TERRAIN_CARDS } from "#/logic/triumph/terrain-card-data.ts";
import {
  boxRect,
  CARD_TABLE_RECT,
  type CardRect,
  type CurrentCard,
  cardOf,
} from "#/logic/triumph/terrain-cards.ts";
import { TerrainCardSvg } from "#/shell/triumph/terrain-card-svg.tsx";

const TOLERANCE = 0.5;
const TABLE = CARD_TABLE_RECT;

function svg(): SVGSVGElement {
  const found = page.getByRole("img").element();
  if (!(found instanceof SVGSVGElement)) {
    throw new Error("No card drawing");
  }
  return found;
}

/** An element's box in table mm: the drawing flips y. */
function tableRect(element: Element): CardRect {
  if (!(element instanceof SVGGraphicsElement)) {
    throw new Error("Not an SVG shape");
  }
  const { x, y, width, height } = element.getBBox();
  return { minX: x, maxX: x + width, minY: -(y + height), maxY: -y };
}

function only(selector: string): Element {
  const found = svg().querySelectorAll(selector);
  if (found.length !== 1 || found[0] === undefined) {
    throw new Error(`Expected one ${selector}, found ${found.length}`);
  }
  return found[0];
}

const markerShape = (number: number) =>
  only(`[data-location="${number}"] circle, [data-location="${number}"] path`);

function within(inner: CardRect, outer: CardRect): boolean {
  return (
    inner.minX >= outer.minX - TOLERANCE &&
    inner.maxX <= outer.maxX + TOLERANCE &&
    inner.minY >= outer.minY - TOLERANCE &&
    inner.maxY <= outer.maxY + TOLERANCE
  );
}

function touches(inner: CardRect, outer: CardRect, side: CardSide): boolean {
  const gap = {
    n: outer.maxY - inner.maxY,
    s: inner.minY - outer.minY,
    e: outer.maxX - inner.maxX,
    w: inner.minX - outer.minX,
  }[side];
  return Math.abs(gap) <= TOLERANCE;
}

/** Whether the arrow lies outside the table across `side` of `box`, and level with the box. */
function beyond(arrow: CardRect, box: CardRect, side: CardSide): boolean {
  switch (side) {
    case "n":
      return arrow.minY >= TABLE.maxY && arrow.minX >= box.minX && arrow.maxX <= box.maxX;
    case "s":
      return arrow.maxY <= TABLE.minY && arrow.minX >= box.minX && arrow.maxX <= box.maxX;
    case "e":
      return arrow.minX >= TABLE.maxX && arrow.minY >= box.minY && arrow.maxY <= box.maxY;
    case "w":
      return arrow.maxX <= TABLE.minX && arrow.minY >= box.minY && arrow.maxY <= box.maxY;
  }
}

/** What is wrong with the drawing of `current`, as one line per fault. */
function faults(current: CurrentCard): string[] {
  const card = cardOf(current);
  const found: string[] = [];
  card.locations.forEach((location, index) => {
    const number = index + 1;
    const marker = tableRect(markerShape(number));
    const box = boxRect(location.box);
    if (!within(marker, box)) {
      found.push(`marker ${number} is outside ${location.box}`);
    }
    for (const side of location.sides) {
      if (!touches(marker, box, side)) {
        found.push(`marker ${number} doesn't touch ${location.box}:${side}`);
      }
      if (
        !touches(tableRect(only(`[data-location="${number}"] [data-bar="${side}"]`)), box, side)
      ) {
        found.push(`marker ${number} has no bar on ${side}`);
      }
    }
  });
  for (const end of card.stream) {
    const arrow = tableRect(only(`[data-stream-end="${end.box}:${end.side}"] polygon`));
    if (!beyond(arrow, boxRect(end.box), end.side)) {
      found.push(`the arrow of ${end.box}:${end.side} is off its side`);
    }
  }
  const band = tableRect(only(`[data-coast="${card.coast}"] rect`));
  if (
    !touches(band, TABLE, card.coast) ||
    !touches(band, TABLE, "n") ||
    !touches(band, TABLE, "s")
  ) {
    found.push(`the coast band isn't along ${card.coast}`);
  }
  return found;
}

function numbersUpright(): boolean {
  return [...svg().querySelectorAll("[data-location] text")].every((text) => {
    const matrix = text instanceof SVGGraphicsElement ? text.getCTM() : null;
    return matrix !== null && matrix.b === 0 && matrix.c === 0 && matrix.a > 0 && matrix.d > 0;
  });
}

describe("the terrain card's drawing", () => {
  it("[card.art#first] draws card 1's markers in their boxes against their sides, its arrows, its coast on the right and Card 1; turned, the coast is on the left and the numbers upright", async () => {
    const screen = await render(<TerrainCardSvg current={{ number: 1, turned: false }} />);

    expect(faults({ number: 1, turned: false })).toEqual([]);
    expect(tableRect(only("[data-coast] rect")).minX).toBeGreaterThan(0);
    await expect.element(page.getByText("Card 1", { exact: true })).toBeVisible();
    expect(svg().querySelector("image, use")).toBeNull();
    expect(numbersUpright()).toBe(true);

    await screen.rerender(<TerrainCardSvg current={{ number: 1, turned: true }} />);

    expect(faults({ number: 1, turned: true })).toEqual([]);
    expect(tableRect(only("[data-coast] rect")).maxX).toBeLessThan(0);
    expect(svg().querySelectorAll("[data-location] text")).toHaveLength(6);
    expect(numbersUpright()).toBe(true);
    await expect.element(page.getByText("Card 1", { exact: true })).toBeVisible();
  });

  it("[card.art#first] draws every card, turned and not, where its data says", async () => {
    const screen = await render(<TerrainCardSvg current={{ number: 1, turned: false }} />);
    const found: string[] = [];
    for (const { number } of TERRAIN_CARDS) {
      for (const isTurned of [false, true]) {
        await screen.rerender(<TerrainCardSvg current={{ number, turned: isTurned }} />);
        found.push(...faults({ number, turned: isTurned }).map((fault) => `${number}: ${fault}`));
      }
    }
    expect(found).toEqual([]);
  });

  it("[card.art#label] the drawing's accessible name is the card in words", async () => {
    await render(<TerrainCardSvg current={{ number: 1, turned: false }} />);

    await expect
      .element(page.getByRole("img"))
      .toHaveAccessibleName(
        /^Terrain card 1\. 1: far left box, left side\. .* Coast: right edge\.$/,
      );
  });

  it("draws the children in table mm, far edge up", async () => {
    await render(
      <TerrainCardSvg current={{ number: 1, turned: false }}>
        <rect data-testid="piece" x={100} y={200} width={50} height={20} />
      </TerrainCardSvg>,
    );

    const piece = page.getByTestId("piece").element();
    const matrix = piece instanceof SVGGraphicsElement ? piece.getCTM() : null;
    const root = svg().getCTM();
    expect(matrix?.d).toBeCloseTo(-(root?.d ?? 0));
  });
});
