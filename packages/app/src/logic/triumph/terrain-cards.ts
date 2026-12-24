import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { TriumphAreaShape } from "#/logic/triumph/terrain.ts";
import { unitMm } from "#/logic/units.ts";

export const CARD_BOXES = ["NW", "N", "NE", "SW", "S", "SE"] as const;
export type CardBox = (typeof CARD_BOXES)[number];
export type CardSide = "n" | "s" | "e" | "w";
export type CoastSide = "e" | "w";

export type CardLocation = { box: CardBox; sides: readonly CardSide[] };
export type StreamEnd = { box: CardBox; side: CardSide };
export type TerrainCard = {
  number: number;
  locations: readonly CardLocation[];
  stream: readonly [StreamEnd, StreamEnd];
  coast: CoastSide;
};

/** The card in play: its number, and whether it is turned. */
export type CurrentCard = { number: number; turned: boolean };

/** A rectangle in table mm, x to the right and y to the far edge. */
export type CardRect = { minX: number; minY: number; maxX: number; maxY: number };

// req: card.deck
export const TERRAIN_CARDS: readonly TerrainCard[] = [
  {
    number: 1,
    locations: [
      { box: "NW", sides: ["w"] },
      { box: "NE", sides: ["s", "w"] },
      { box: "S", sides: ["n", "w"] },
      { box: "SW", sides: ["s", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "NW", sides: ["s"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 2,
    locations: [
      { box: "SW", sides: ["w"] },
      { box: "SE", sides: ["n", "w"] },
      { box: "NW", sides: ["w"] },
      { box: "N", sides: ["s", "w"] },
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["n", "e"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 3,
    locations: [
      { box: "NW", sides: ["w"] },
      { box: "SE", sides: ["s", "w"] },
      { box: "N", sides: ["s", "e"] },
      { box: "SW", sides: ["w"] },
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["e"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 4,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["s"] },
      { box: "S", sides: ["n", "e"] },
      { box: "SW", sides: ["s"] },
      { box: "SE", sides: ["s"] },
      { box: "NW", sides: ["e"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 5,
    locations: [
      { box: "SE", sides: ["s"] },
      { box: "SW", sides: ["e"] },
      { box: "NW", sides: ["n", "e"] },
      { box: "N", sides: ["s", "e"] },
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["s", "w"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 6,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["s", "w"] },
      { box: "S", sides: ["n", "w"] },
      { box: "NW", sides: ["n", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "SW", sides: ["n"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 7,
    locations: [
      { box: "SW", sides: ["w"] },
      { box: "SE", sides: ["w"] },
      { box: "N", sides: ["s", "w"] },
      { box: "SW", sides: ["n"] },
      { box: "NE", sides: ["n"] },
      { box: "NE", sides: ["s"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 8,
    locations: [
      { box: "NW", sides: ["n"] },
      { box: "NE", sides: ["s"] },
      { box: "SW", sides: ["s", "w"] },
      { box: "N", sides: ["s", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 9,
    locations: [
      { box: "SW", sides: ["w"] },
      { box: "NE", sides: ["n", "w"] },
      { box: "N", sides: ["s", "e"] },
      { box: "NW", sides: ["s", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "SE", sides: ["n"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 10,
    locations: [
      { box: "SW", sides: ["w"] },
      { box: "NE", sides: ["s", "w"] },
      { box: "NW", sides: ["s", "w"] },
      { box: "S", sides: ["n", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 11,
    locations: [
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["s", "w"] },
      { box: "N", sides: ["s", "w"] },
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["n"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 12,
    locations: [
      { box: "SW", sides: ["w"] },
      { box: "NW", sides: ["n"] },
      { box: "SE", sides: ["s"] },
      { box: "N", sides: ["s", "e"] },
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["e"] },
    ],
    stream: [
      { box: "NW", side: "w" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 13,
    locations: [
      { box: "SE", sides: ["s"] },
      { box: "NW", sides: ["e"] },
      { box: "SW", sides: ["n", "w"] },
      { box: "S", sides: ["n", "e"] },
      { box: "NE", sides: ["n"] },
      { box: "NE", sides: ["s"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 14,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "SE", sides: ["s", "w"] },
      { box: "N", sides: ["s", "e"] },
      { box: "SE", sides: ["n"] },
      { box: "NW", sides: ["w"] },
      { box: "NW", sides: ["s"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 15,
    locations: [
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["n", "w"] },
      { box: "N", sides: ["s", "e"] },
      { box: "SW", sides: ["w"] },
      { box: "SW", sides: ["e"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "s" },
    ],
    coast: "e",
  },
  {
    number: 16,
    locations: [
      { box: "NW", sides: ["w"] },
      { box: "SE", sides: ["w"] },
      { box: "NW", sides: ["s"] },
      { box: "S", sides: ["n", "w"] },
      { box: "NE", sides: ["n"] },
      { box: "NE", sides: ["s"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 17,
    locations: [
      { box: "SW", sides: ["s"] },
      { box: "NW", sides: ["n", "w"] },
      { box: "N", sides: ["s", "e"] },
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["e"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 18,
    locations: [
      { box: "NW", sides: ["w"] },
      { box: "SW", sides: ["s", "e"] },
      { box: "SW", sides: ["n", "w"] },
      { box: "N", sides: ["s", "w"] },
      { box: "NE", sides: ["n"] },
      { box: "SE", sides: ["n"] },
    ],
    stream: [
      { box: "NW", side: "n" },
      { box: "SW", side: "w" },
    ],
    coast: "e",
  },
  {
    number: 19,
    locations: [
      { box: "NE", sides: ["e"] },
      { box: "SW", sides: ["n", "e"] },
      { box: "NE", sides: ["s", "w"] },
      { box: "NW", sides: ["n"] },
      { box: "SE", sides: ["e"] },
      { box: "SE", sides: ["s", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 20,
    locations: [
      { box: "SE", sides: ["e"] },
      { box: "NE", sides: ["s", "w"] },
      { box: "SW", sides: ["s"] },
      { box: "NW", sides: ["n"] },
      { box: "NE", sides: ["e"] },
      { box: "S", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 21,
    locations: [
      { box: "SW", sides: ["s"] },
      { box: "NW", sides: ["s", "e"] },
      { box: "SE", sides: ["n"] },
      { box: "SE", sides: ["s", "e"] },
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["e"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 22,
    locations: [
      { box: "SW", sides: ["s"] },
      { box: "NE", sides: ["w"] },
      { box: "SE", sides: ["s", "w"] },
      { box: "SE", sides: ["n"] },
      { box: "NE", sides: ["e"] },
      { box: "NW", sides: ["s", "e"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
  {
    number: 23,
    locations: [
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["s"] },
      { box: "SE", sides: ["w"] },
      { box: "NE", sides: ["n", "w"] },
      { box: "NE", sides: ["e"] },
      { box: "S", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
  {
    number: 24,
    locations: [
      { box: "SE", sides: ["s"] },
      { box: "NE", sides: ["n", "w"] },
      { box: "NW", sides: ["s", "e"] },
      { box: "SE", sides: ["n"] },
      { box: "NE", sides: ["e"] },
      { box: "SW", sides: ["s"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
  {
    number: 25,
    locations: [
      { box: "SE", sides: ["e"] },
      { box: "NW", sides: ["n"] },
      { box: "NW", sides: ["s", "e"] },
      { box: "SE", sides: ["w"] },
      { box: "NE", sides: ["e"] },
      { box: "NE", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 26,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "SE", sides: ["s", "w"] },
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["n"] },
      { box: "SW", sides: ["s"] },
      { box: "S", sides: ["n", "e"] },
    ],
    stream: [
      { box: "NE", side: "e" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 27,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["n"] },
      { box: "SE", sides: ["n", "w"] },
      { box: "NW", sides: ["n", "e"] },
      { box: "SW", sides: ["s"] },
      { box: "S", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NE", side: "e" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 28,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "SW", sides: ["n", "e"] },
      { box: "NE", sides: ["s"] },
      { box: "NW", sides: ["n"] },
      { box: "SE", sides: ["e"] },
      { box: "N", sides: ["s", "e"] },
    ],
    stream: [
      { box: "NE", side: "e" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 29,
    locations: [
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["s", "e"] },
      { box: "SW", sides: ["e"] },
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["s"] },
      { box: "NE", sides: ["s", "w"] },
    ],
    stream: [
      { box: "NE", side: "e" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 30,
    locations: [
      { box: "SE", sides: ["e"] },
      { box: "NW", sides: ["e"] },
      { box: "SW", sides: ["e"] },
      { box: "NE", sides: ["n"] },
      { box: "NW", sides: ["n"] },
      { box: "S", sides: ["n", "e"] },
    ],
    stream: [
      { box: "NE", side: "e" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 31,
    locations: [
      { box: "NW", sides: ["n"] },
      { box: "NE", sides: ["w"] },
      { box: "SE", sides: ["s", "e"] },
      { box: "SW", sides: ["s"] },
      { box: "NE", sides: ["e"] },
      { box: "S", sides: ["n", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 32,
    locations: [
      { box: "SW", sides: ["s"] },
      { box: "SE", sides: ["n", "w"] },
      { box: "NW", sides: ["s"] },
      { box: "SE", sides: ["s", "e"] },
      { box: "NW", sides: ["n"] },
      { box: "NE", sides: ["e"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 33,
    locations: [
      { box: "NW", sides: ["n"] },
      { box: "SE", sides: ["w"] },
      { box: "SE", sides: ["s", "e"] },
      { box: "NW", sides: ["s"] },
      { box: "SW", sides: ["s"] },
      { box: "N", sides: ["s"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "s" },
    ],
    coast: "w",
  },
  {
    number: 34,
    locations: [
      { box: "NE", sides: ["e"] },
      { box: "NW", sides: ["n"] },
      { box: "SE", sides: ["n"] },
      { box: "SW", sides: ["s"] },
      { box: "SE", sides: ["s"] },
      { box: "N", sides: ["s", "w"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
  {
    number: 35,
    locations: [
      { box: "SE", sides: ["s"] },
      { box: "SW", sides: ["n"] },
      { box: "NW", sides: ["e"] },
      { box: "NW", sides: ["n"] },
      { box: "SW", sides: ["s"] },
      { box: "NE", sides: ["s"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
  {
    number: 36,
    locations: [
      { box: "NE", sides: ["e"] },
      { box: "SW", sides: ["n"] },
      { box: "SE", sides: ["s"] },
      { box: "NW", sides: ["n", "e"] },
      { box: "SW", sides: ["s"] },
      { box: "S", sides: ["n", "e"] },
    ],
    stream: [
      { box: "NE", side: "n" },
      { box: "SE", side: "e" },
    ],
    coast: "w",
  },
];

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

// req: pack.table-menu, pack.new-dialog-setup
/** Whether the game has terrain cards, and so the "Set up battle" wizard. */
export function terrainCardsOffered(gameId: GameId): boolean {
  return gameId === "triumph";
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
  const offered = terrainCardsOffered(gameId);
  return {
    offered,
    enabled: offered && table.width === CARD_TABLE.width && table.depth === CARD_TABLE.depth,
  };
}
