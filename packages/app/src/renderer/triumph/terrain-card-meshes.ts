import { itemAt } from "@wargaming/core/lists.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import {
  CARD_BOXES,
  type CardSide,
  type StreamEnd,
  type TerrainCard,
} from "#/logic/triumph/terrain-card-data.ts";
import {
  boxRect,
  CARD_TABLE_RECT,
  type CardRect,
  locationRect,
} from "#/logic/triumph/terrain-cards.ts";
import { type PlanMesh, pathMesh, polygonMesh } from "#/renderer/terrain/drape-geometry.ts";

const TABLE = CARD_TABLE_RECT;
const BORDER_HALF_WIDTH = 1.5;
const DASH = { on: 12, off: 10 } as const;
const BAR_HALF_WIDTH = 7;
const BAR_OVERHANG = 16;
const COAST_MM = 48;
const WAVE = { step: 40, bulge: 10, sample: 5, halfWidth: 2 } as const;
/** Inside the box, as the table has no margin: distances in from the side. */
const ARROW = { tail: 10, tip: 92, head: 26, halfWidth: 5 } as const;
const DISC_SEGMENTS = 48;

const OUTWARD: Readonly<Record<CardSide, PlanePoint>> = {
  n: { x: 0, y: 1 },
  s: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  w: { x: -1, y: 0 },
};

/** One location's marker: its outline, the bars on the sides it touches, and where its number goes. */
export type MarkerMeshes = {
  number: number;
  disc: PlanMesh;
  bars: PlanMesh;
  centre: PlanePoint;
  half: boolean;
};

function merged(meshes: readonly PlanMesh[]): PlanMesh {
  const out: PlanMesh = { points: [], triangles: [] };
  for (const mesh of meshes) {
    const base = out.points.length;
    out.points.push(...mesh.points);
    out.triangles.push(...mesh.triangles.map((index) => index + base));
  }
  return out;
}

export function rectOutline(rect: CardRect): PlanePoint[] {
  return [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY },
  ];
}

function rectCentre(rect: CardRect): PlanePoint {
  return { x: (rect.minX + rect.maxX) / 2, y: (rect.minY + rect.maxY) / 2 };
}

function dashes(from: PlanePoint, to: PlanePoint): PlanMesh[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const at = (distance: number): PlanePoint => ({
    x: from.x + ((to.x - from.x) * distance) / length,
    y: from.y + ((to.y - from.y) * distance) / length,
  });
  const out: PlanMesh[] = [];
  for (let start = 0; start < length; start += DASH.on + DASH.off) {
    out.push(pathMesh([at(start), at(Math.min(length, start + DASH.on))], BORDER_HALF_WIDTH));
  }
  return out;
}

// req: card.overlay
/** The six boxes' borders, dashed. */
export function boxBorders(): PlanMesh {
  return merged(
    CARD_BOXES.flatMap((box) => {
      const corners = rectOutline(boxRect(box));
      return corners.flatMap((corner, i) =>
        dashes(corner, itemAt(corners, (i + 1) % corners.length)),
      );
    }),
  );
}

// req: card.overlay
/** The coast's band along its edge, and the wave down its inner side. */
export function coastMeshes(card: TerrainCard): { band: PlanMesh; wave: PlanMesh } {
  const east = card.coast === "e";
  const band: CardRect = east
    ? { ...TABLE, minX: TABLE.maxX - COAST_MM }
    : { ...TABLE, maxX: TABLE.minX + COAST_MM };
  const x = east ? band.minX : band.maxX;
  const wave: PlanePoint[] = [];
  for (let y = TABLE.maxY; y >= TABLE.minY; y -= WAVE.sample) {
    wave.push({ x: x + WAVE.bulge * Math.sin((Math.PI * y) / WAVE.step), y });
  }
  return { band: polygonMesh(rectOutline(band)), wave: pathMesh(wave, WAVE.halfWidth) };
}

function sideMiddle(rect: CardRect, side: CardSide): PlanePoint {
  const centre = rectCentre(rect);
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

// req: card.overlay
/** An arrow just inside the middle of the stream end's side, pointing into the box. */
export function streamArrow(end: StreamEnd): PlanMesh {
  const edge = sideMiddle(boxRect(end.box), end.side);
  const out = OUTWARD[end.side];
  const at = (distance: number, across = 0): PlanePoint => ({
    x: edge.x + out.x * distance - out.y * across,
    y: edge.y + out.y * distance + out.x * across,
  });
  const base = -(ARROW.tip - ARROW.head);
  const shaft = pathMesh([at(-ARROW.tail), at(base)], ARROW.halfWidth);
  const head = polygonMesh([at(-ARROW.tip), at(base, ARROW.head / 2), at(base, -ARROW.head / 2)]);
  return merged([shaft, head]);
}

function discOutline(rect: CardRect, flatSide: CardSide | null): PlanePoint[] {
  const radius = Math.max(rect.maxX - rect.minX, rect.maxY - rect.minY) / 2;
  if (flatSide === null) {
    const centre = rectCentre(rect);
    return Array.from({ length: DISC_SEGMENTS }, (_, i) => {
      const angle = (2 * Math.PI * i) / DISC_SEGMENTS;
      return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
    });
  }
  const flat = sideMiddle(rect, flatSide);
  const inward = { x: -OUTWARD[flatSide].x, y: -OUTWARD[flatSide].y };
  const across = { x: -inward.y, y: inward.x };
  return Array.from({ length: DISC_SEGMENTS / 2 + 1 }, (_, i) => {
    const angle = (Math.PI * i) / (DISC_SEGMENTS / 2);
    const [along, into] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return {
      x: flat.x + across.x * along + inward.x * into,
      y: flat.y + across.y * along + inward.y * into,
    };
  });
}

function sideBar(rect: CardRect, box: CardRect, side: CardSide): PlanMesh {
  const edge = sideMiddle(box, side);
  const ends: [PlanePoint, PlanePoint] =
    side === "n" || side === "s"
      ? [
          { x: rect.minX - BAR_OVERHANG, y: edge.y },
          { x: rect.maxX + BAR_OVERHANG, y: edge.y },
        ]
      : [
          { x: edge.x, y: rect.minY - BAR_OVERHANG },
          { x: edge.x, y: rect.maxY + BAR_OVERHANG },
        ];
  return pathMesh(ends, BAR_HALF_WIDTH);
}

// req: card.overlay
/** Location `number`'s marker at `locationRect`: a half disc when it is narrower than it is wide. */
export function markerMeshes(card: TerrainCard, number: number): MarkerMeshes {
  const location = card.locations[number - 1];
  if (location === undefined) {
    throw new Error(`There is no location ${number}`);
  }
  const rect = locationRect(card, number);
  const box = boxRect(location.box);
  const [onlySide] = location.sides;
  const half = rect.maxX - rect.minX !== rect.maxY - rect.minY && onlySide !== undefined;
  return {
    number,
    disc: polygonMesh(discOutline(rect, half ? onlySide : null)),
    bars: merged(location.sides.map((side) => sideBar(rect, box, side))),
    centre: rectCentre(rect),
    half,
  };
}
