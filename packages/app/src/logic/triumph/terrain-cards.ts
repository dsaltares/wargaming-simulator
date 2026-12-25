import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { TriumphAreaShape } from "#/logic/triumph/terrain.ts";
import { unitMm } from "#/logic/units.ts";
import {
  CARD_BOXES,
  type CardBox,
  type CardSide,
  type StreamEnd,
  TERRAIN_CARDS,
  type TerrainCard,
} from "./terrain-card-data.ts";

/** The card in play: its number, and whether it is turned. */
export type CurrentCard = { number: number; turned: boolean };

/** A rectangle in table mm, x to the right and y to the far edge. */
export type CardRect = { minX: number; minY: number; maxX: number; maxY: number };

/** The table the cards are drawn for. */
export const CARD_TABLE: Table = { width: 960, depth: 640, mat: "grass" };

/** The card's table as a rectangle in table mm, centred on the origin. */
export const CARD_TABLE_RECT: CardRect = {
  minX: -CARD_TABLE.width / 2,
  minY: -CARD_TABLE.depth / 2,
  maxX: CARD_TABLE.width / 2,
  maxY: CARD_TABLE.depth / 2,
};

const BOX_MM = 16 * unitMm("mu");

const MARKER_MM = 6 * unitMm("mu");

const HALF_DISC_LOCATIONS: readonly number[] = [1, 5];

// req: tgen.layout
/** An Edge piece at a half disc's location, else an Ordinary one. */
export function locationShape(number: number): TriumphAreaShape {
  return HALF_DISC_LOCATIONS.includes(number) ? "edge" : "ordinary";
}

const TURNED_SIDE = { n: "s", s: "n", e: "w", w: "e" } as const satisfies Record<
  CardSide,
  CardSide
>;

// req: card.turn
export function turned(card: TerrainCard): TerrainCard {
  const [from, to] = card.stream;
  return {
    number: card.number,
    locations: card.locations.map(({ box, sides }) => ({
      box: turnedBox(box),
      sides: sides.map((side) => TURNED_SIDE[side]),
    })),
    stream: [turnedEnd(from), turnedEnd(to)],
    coast: TURNED_SIDE[card.coast],
  };
}

function turnedEnd({ box, side }: StreamEnd): StreamEnd {
  return { box: turnedBox(box), side: TURNED_SIDE[side] };
}

function turnedBox(box: CardBox): CardBox {
  return CARD_BOXES[CARD_BOXES.length - 1 - CARD_BOXES.indexOf(box)] ?? box;
}

// req: card.draw
export function cardNumber(a: number, b: number): number {
  return 6 * (a - 1) + b;
}

export function cardOf({ number, turned: isTurned }: CurrentCard): TerrainCard {
  const card = TERRAIN_CARDS[number - 1];
  if (card === undefined) {
    throw new Error(`There is no terrain card ${number}`);
  }
  return isTurned ? turned(card) : card;
}

// req: card.deck
export function boxRect(box: CardBox): CardRect {
  const column = CARD_BOXES.indexOf(box) % 3;
  const far = CARD_BOXES.indexOf(box) < 3;
  const minX = -CARD_TABLE.width / 2 + column * BOX_MM;
  const minY = far ? 0 : -CARD_TABLE.depth / 2;
  return { minX, minY, maxX: minX + BOX_MM, maxY: minY + BOX_MM };
}

// req: card.deck
/** Where location `number` (1 to 6) of the card has its marker: a half disc's for 1 and 5. */
export function locationRect(card: TerrainCard, number: number): CardRect {
  const location = card.locations[number - 1];
  if (location === undefined) {
    throw new Error(`There is no location ${number}`);
  }
  const box = boxRect(location.box);
  const depth = locationShape(number) === "edge" ? MARKER_MM / 2 : MARKER_MM;
  const centre = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  let rect: CardRect = {
    minX: centre.x - MARKER_MM / 2,
    minY: centre.y - MARKER_MM / 2,
    maxX: centre.x + MARKER_MM / 2,
    maxY: centre.y + MARKER_MM / 2,
  };
  for (const side of location.sides) {
    rect = against(rect, box, side, location.sides.length === 1 ? depth : MARKER_MM);
  }
  return rect;
}

/** The rect moved against the box's side, `depth` deep away from it. */
function against(rect: CardRect, box: CardRect, side: CardSide, depth: number): CardRect {
  switch (side) {
    case "n":
      return { ...rect, maxY: box.maxY, minY: box.maxY - depth };
    case "s":
      return { ...rect, minY: box.minY, maxY: box.minY + depth };
    case "e":
      return { ...rect, maxX: box.maxX, minX: box.maxX - depth };
    case "w":
      return { ...rect, minX: box.minX, maxX: box.minX + depth };
  }
}

// req: pack.table-menu
/** Whether the game has terrain cards, and its table is the one they are drawn for. */
export function terrainCardsFit(
  gameId: GameId,
  table: { width: number; depth: number },
): {
  offered: boolean;
  enabled: boolean;
} {
  const offered = gameId === "triumph";
  return {
    offered,
    enabled: offered && table.width === CARD_TABLE.width && table.depth === CARD_TABLE.depth,
  };
}
