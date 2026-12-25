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
