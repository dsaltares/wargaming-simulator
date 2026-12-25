import type { CardBox, CardLocation, CardSide, CoastSide, StreamEnd } from "./terrain-card-data.ts";
import { CARD_BOXES } from "./terrain-card-data.ts";
import type { CurrentCard } from "./terrain-cards.ts";
import { cardOf } from "./terrain-cards.ts";

/** Each of `CARD_BOXES` in words, in its order. */
const BOX_WORDS = [
  "far left box",
  "far middle box",
  "far right box",
  "near left box",
  "near middle box",
  "near right box",
] as const;

const boxWords = (box: CardBox) => BOX_WORDS[CARD_BOXES.indexOf(box)];

const SIDE_WORDS: Readonly<Record<CardSide, string>> = {
  n: "far",
  s: "near",
  e: "right",
  w: "left",
};

const COAST_WORDS: Readonly<Record<CoastSide, string>> = { e: "right edge", w: "left edge" };

// req: card.art
/** The card in words, as its drawing's text alternative. */
export function terrainCardText(current: CurrentCard): string {
  const card = cardOf(current);
  const [from, to] = card.stream;
  return [
    `Terrain card ${current.number}${current.turned ? ", turned" : ""}.`,
    ...card.locations.map((location, index) => `${index + 1}: ${locationWords(location)}.`),
    `Stream: ${endWords(from)}, to ${endWords(to)}.`,
    `Coast: ${COAST_WORDS[card.coast]}.`,
  ].join(" ");
}

function locationWords({ box, sides }: CardLocation): string {
  const words = sides.map((side) => SIDE_WORDS[side]).join(" and ");
  return `${boxWords(box)}, ${words} ${sides.length === 1 ? "side" : "sides"}`;
}

function endWords({ box, side }: StreamEnd): string {
  return `${boxWords(box)}, ${SIDE_WORDS[side]} side`;
}
