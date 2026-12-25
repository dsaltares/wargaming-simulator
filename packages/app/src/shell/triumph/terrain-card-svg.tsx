import type { ReactNode } from "react";
import {
  CARD_BOXES,
  type CardSide,
  type StreamEnd,
  type TerrainCard,
} from "#/logic/triumph/terrain-card-data.ts";
import { terrainCardText } from "#/logic/triumph/terrain-card-text.ts";
import {
  boxRect,
  CARD_TABLE_RECT,
  type CardRect,
  type CurrentCard,
  cardOf,
  locationRect,
} from "#/logic/triumph/terrain-cards.ts";

const TABLE = CARD_TABLE_RECT;
const MARGIN = 100;
const COAST_MM = 48;
const BAR_MM = 14;
const BAR_OVERHANG = 16;
const ARROW = { from: 92, to: 10, head: 26 } as const;

type Point = { x: number; y: number };

/** Where a table point is drawn: the far edge is up, so y is flipped. */
const svgY = (y: number) => -y;

const OUTWARD: Readonly<Record<CardSide, Point>> = {
  n: { x: 0, y: 1 },
  s: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  w: { x: -1, y: 0 },
};

export type TerrainCardSvgProps = {
  current: CurrentCard;
  /** Drawn over the card, in table mm: x to the right, y to the far edge. */
  children?: ReactNode;
};

// req: card.art
/** The card as an inline SVG of the table, far edge up, and "Card <number>" under it. */
export function TerrainCardSvg({ current, children }: TerrainCardSvgProps) {
  const card = cardOf(current);
  const width = TABLE.maxX - TABLE.minX + 2 * MARGIN;
  const depth = TABLE.maxY - TABLE.minY + 2 * MARGIN;
  return (
    <figure className="grid justify-items-center gap-1">
      <svg
        role="img"
        aria-label={terrainCardText(current)}
        viewBox={`${TABLE.minX - MARGIN} ${svgY(TABLE.maxY) - MARGIN} ${width} ${depth}`}
        className="w-full select-none"
      >
        <rect
          x={TABLE.minX}
          y={svgY(TABLE.maxY)}
          width={TABLE.maxX - TABLE.minX}
          height={TABLE.maxY - TABLE.minY}
          className="fill-secondary stroke-muted-foreground"
          strokeWidth={4}
        />
        <CoastBand card={card} />
        {CARD_BOXES.map((box) => (
          <rect
            key={box}
            {...svgRect(boxRect(box))}
            className="fill-none stroke-muted-foreground"
            strokeWidth={2}
            strokeDasharray="12 10"
          />
        ))}
        {card.stream.map((end) => (
          <StreamArrow key={`${end.box}${end.side}`} end={end} />
        ))}
        {card.locations.map((_, index) => (
          <Marker key={String(index + 1)} card={card} number={index + 1} />
        ))}
        <g transform="scale(1 -1)">{children}</g>
      </svg>
      <figcaption className="text-sm font-medium">Card {current.number}</figcaption>
    </figure>
  );
}

function svgRect(rect: CardRect) {
  return {
    x: rect.minX,
    y: svgY(rect.maxY),
    width: rect.maxX - rect.minX,
    height: rect.maxY - rect.minY,
  };
}

function CoastBand({ card }: { card: TerrainCard }) {
  const east = card.coast === "e";
  const band: CardRect = east
    ? { ...TABLE, minX: TABLE.maxX - COAST_MM }
    : { ...TABLE, maxX: TABLE.minX + COAST_MM };
  const middle = (band.minX + band.maxX) / 2;
  return (
    <g data-coast={card.coast}>
      <rect {...svgRect(band)} className="fill-sky-500/30 dark:fill-sky-400/25" />
      <path
        d={wavePath(east ? band.minX : band.maxX)}
        className="fill-none stroke-sky-600 dark:stroke-sky-400"
        strokeWidth={4}
      />
      <text
        x={middle}
        y={0}
        transform={`rotate(${east ? 90 : -90} ${middle} 0)`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={30}
        className="fill-sky-800 font-medium dark:fill-sky-200"
      >
        Coast
      </text>
    </g>
  );
}

/** A wave down the band's inner edge, the table's whole depth. */
function wavePath(x: number): string {
  const step = 40;
  const parts = [`M ${x} ${svgY(TABLE.maxY)}`];
  for (let y = TABLE.maxY; y > TABLE.minY; y -= step) {
    const bulge = (y / step) % 2 === 0 ? 10 : -10;
    parts.push(`Q ${x + bulge} ${svgY(y - step / 2)} ${x} ${svgY(y - step)}`);
  }
  return parts.join(" ");
}

/** The middle of a box's side, in table mm. */
function sideMiddle(rect: CardRect, side: CardSide): Point {
  const centre = { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
  switch (side) {
    case "n":
      return { ...centre, y: rect.maxY };
    case "s":
      return { ...centre, y: rect.minY };
    case "e":
      return { ...centre, x: rect.maxX };
    case "w":
      return { ...centre, x: rect.minX };
  }
}

function StreamArrow({ end }: { end: StreamEnd }) {
  const edge = sideMiddle(boxRect(end.box), end.side);
  const out = OUTWARD[end.side];
  const at = (distance: number, across = 0): Point => ({
    x: edge.x + out.x * distance - out.y * across,
    y: edge.y + out.y * distance + out.x * across,
  });
  const tail = at(ARROW.from);
  const tip = at(ARROW.to);
  const head = [
    tip,
    at(ARROW.to + ARROW.head, ARROW.head / 2),
    at(ARROW.to + ARROW.head, -ARROW.head / 2),
  ];
  const label = streamLabel(edge, end.side);
  return (
    <g
      data-stream-end={`${end.box}:${end.side}`}
      className="fill-sky-600 stroke-sky-600 dark:fill-sky-400 dark:stroke-sky-400"
    >
      <line x1={tail.x} y1={svgY(tail.y)} x2={tip.x} y2={svgY(tip.y)} strokeWidth={10} />
      <polygon points={head.map(({ x, y }) => `${x},${svgY(y)}`).join(" ")} strokeWidth={0} />
      <text
        x={label.x}
        y={label.y}
        textAnchor={label.anchor}
        dominantBaseline="central"
        fontSize={28}
        strokeWidth={0}
        className="fill-sky-800 font-medium dark:fill-sky-200"
      >
        Stream
      </text>
    </g>
  );
}

/** Where "Stream" stands, in the drawing: beside an arrow on n or s, over one on e or w, inside the margin. */
function streamLabel(edge: Point, side: CardSide): Point & { anchor: "start" | "end" } {
  const middle = (ARROW.from + ARROW.to) / 2;
  switch (side) {
    case "n":
      return { x: edge.x + 18, y: svgY(edge.y + middle), anchor: "start" };
    case "s":
      return { x: edge.x + 18, y: svgY(edge.y - middle), anchor: "start" };
    case "e":
      return { x: edge.x + 6, y: svgY(edge.y) - 34, anchor: "start" };
    case "w":
      return { x: edge.x - 6, y: svgY(edge.y) - 34, anchor: "end" };
  }
}

function Marker({ card, number }: { card: TerrainCard; number: number }) {
  const location = card.locations[number - 1];
  if (location === undefined) {
    return null;
  }
  const rect = locationRect(card, number);
  const box = boxRect(location.box);
  const centre = { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
  const [onlySide] = location.sides;
  const half = rect.maxX - rect.minX !== rect.maxY - rect.minY && onlySide !== undefined;
  return (
    <g data-location={number}>
      {location.sides.map((side) => (
        <SideBar key={side} rect={rect} box={box} side={side} />
      ))}
      {half ? (
        <path d={halfDiscPath(rect, onlySide)} className="fill-emerald-600 dark:fill-emerald-500" />
      ) : (
        <circle
          cx={centre.x}
          cy={svgY(centre.y)}
          r={(rect.maxX - rect.minX) / 2}
          className="fill-emerald-600 dark:fill-emerald-500"
        />
      )}
      <text
        x={centre.x}
        y={svgY(centre.y)}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={half ? 46 : 60}
        className="fill-white font-semibold dark:fill-emerald-950"
      >
        {number}
      </text>
    </g>
  );
}

/** A bar on the box's side, along the marker that must touch it. */
function SideBar({ rect, box, side }: { rect: CardRect; box: CardRect; side: CardSide }) {
  const edge = sideMiddle(box, side);
  const along =
    side === "n" || side === "s"
      ? { x1: rect.minX - BAR_OVERHANG, x2: rect.maxX + BAR_OVERHANG, y1: edge.y, y2: edge.y }
      : { x1: edge.x, x2: edge.x, y1: rect.minY - BAR_OVERHANG, y2: rect.maxY + BAR_OVERHANG };
  return (
    <line
      data-bar={side}
      x1={along.x1}
      y1={svgY(along.y1)}
      x2={along.x2}
      y2={svgY(along.y2)}
      strokeWidth={BAR_MM}
      strokeLinecap="round"
      className="stroke-emerald-800 dark:stroke-emerald-300"
    />
  );
}

/** A half disc filling `rect`, its flat side on `side`. */
function halfDiscPath(rect: CardRect, side: CardSide): string {
  const flat = sideMiddle(rect, side);
  const radius = Math.max(rect.maxX - rect.minX, rect.maxY - rect.minY) / 2;
  const out = OUTWARD[side];
  const across = { x: -out.y * radius, y: out.x * radius };
  const start = { x: flat.x + across.x, y: flat.y + across.y };
  const finish = { x: flat.x - across.x, y: flat.y - across.y };
  return `M ${start.x} ${svgY(start.y)} A ${radius} ${radius} 0 0 0 ${finish.x} ${svgY(finish.y)} Z`;
}
