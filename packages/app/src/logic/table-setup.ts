import { roundPosition } from "@wargaming/core/model/clamp.ts";
import type {
  Deployment,
  DeploymentLine,
  Zone,
  ZoneSide,
} from "@wargaming/core/model/deployment.ts";
import type { PlanePoint, Size } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

export type SizePresetId =
  "6x4-ft" | "4x4-ft" | "3x3-ft" | "3x2-ft" | "2x2-ft" | "battle-march" | "triumph";

export type SizePreset = Size & { id: SizePresetId; name: string };

// req: setup.sizes
export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: "6x4-ft", name: "6 × 4 ft", width: 1829, depth: 1219 },
  { id: "4x4-ft", name: "4 × 4 ft", width: 1219, depth: 1219 },
  { id: "3x3-ft", name: "3 × 3 ft", width: 914, depth: 914 },
  { id: "3x2-ft", name: "3 × 2 ft", width: 914, depth: 610 },
  { id: "2x2-ft", name: "2 × 2 ft", width: 610, depth: 610 },
  { id: "battle-march", name: "Battle March (44 × 30 in)", width: 1118, depth: 762 },
  { id: "triumph", name: "Triumph! (960 × 640 mm)", width: 960, depth: 640 },
];

export type ZoneDraft = Omit<Zone, "id">;
export type LineDraft = Omit<DeploymentLine, "id">;
export type Layout = { zones: ZoneDraft[]; lines: LineDraft[] };

export type MapDef = {
  id: string;
  name: string;
  mirrorable: boolean;
  layout: (size: Size) => Layout;
};

export type MapGroup = {
  id: string;
  name: string;
  size?: SizePresetId;
  maps: MapDef[];
};

// req: deploy.zones-geometry
export function inMm(inches: number): number {
  return roundPosition(inches * 25.4);
}

// req: deploy.zones-geometry
export function edge(size: Size): PlanePoint {
  return { x: size.width / 2, y: size.depth / 2 };
}

/** Two coordinates on one axis, low then high. */
type Span = readonly [number, number];

// req: deploy.zones-geometry
export function rect(name: string, side: ZoneSide, [x0, x1]: Span, [y0, y1]: Span): ZoneDraft {
  return poly(name, side, [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]);
}

// req: deploy.zones-geometry
export function poly(name: string, side: ZoneSide, points: readonly PlanePoint[]): ZoneDraft {
  return {
    name,
    side,
    outline: points.map(({ x, y }) => ({ x: roundPosition(x), y: roundPosition(y) })),
  };
}

// req: deploy.lines-geometry
export function gridLines(size: Size, columns: number, rows: number): LineDraft[] {
  const { x: east, y: north } = edge(size);
  const xs = cuts(-east, size.width, columns);
  const ys = cuts(-north, size.depth, rows);
  return [
    ...xs.map((x) => ({ from: { x, y: -north }, to: { x, y: north } })),
    ...ys.map((y) => ({ from: { x: -east, y }, to: { x: east, y } })),
  ];
}

function cuts(start: number, length: number, parts: number): number[] {
  return Array.from({ length: parts - 1 }, (_, index) =>
    roundPosition(start + (length * (index + 1)) / parts),
  );
}

const ZONE_A = "Deployment Zone A";
const ZONE_B = "Deployment Zone B";

function zonesOnly(...zones: ZoneDraft[]): Layout {
  return { zones, lines: [] };
}

// req: deploy.zones-geometry
function northSouthStrips(size: Size, inchesFromCentre: number): Layout {
  const { x: east, y: north } = edge(size);
  const y = inMm(inchesFromCentre);
  return zonesOnly(
    rect(ZONE_A, "a", [-east, east], [y, north]),
    rect(ZONE_B, "b", [-east, east], [-north, -y]),
  );
}

// req: deploy.zones-geometry
function westEastStrips(size: Size, inchesFromCentre: number): Layout {
  const { x: east, y: north } = edge(size);
  const x = inMm(inchesFromCentre);
  return zonesOnly(
    rect(ZONE_A, "a", [-east, -x], [-north, north]),
    rect(ZONE_B, "b", [x, east], [-north, north]),
  );
}

// req: deploy.zones-geometry
function flankAttack(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const flank = east - inMm(18);
  const y = inMm(12);
  return zonesOnly(
    rect(ZONE_A, "a", [-flank, flank], [y, north]),
    rect("Right Flank", "a", [-east, -flank], [y, north]),
    rect("Left Flank", "a", [flank, east], [y, north]),
    rect(ZONE_B, "b", [-flank, flank], [-north, -y]),
    rect("Left Flank", "b", [-east, -flank], [-north, -y]),
    rect("Right Flank", "b", [flank, east], [-north, -y]),
  );
}

// req: deploy.zones-geometry
function diagonalMeeting(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const { width, depth } = size;
  const along = (inMm(6) * Math.sqrt(width * width + depth * depth)) / width;
  const across = (along * width) / depth;
  return zonesOnly(
    poly(ZONE_A, "a", [
      { x: -east, y: -north + along },
      { x: east - across, y: north },
      { x: -east, y: north },
    ]),
    poly(ZONE_B, "b", [
      { x: -east + across, y: -north },
      { x: east, y: -north },
      { x: east, y: north - along },
    ]),
  );
}

// req: deploy.zones-geometry
function breakPoint(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const x = east - inMm(9);
  const y = inMm(9);
  return zonesOnly(
    rect(ZONE_A, "a", [-x, x], [y, north]),
    rect(ZONE_B, "b", [-x, x], [-north, -y]),
  );
}

// req: deploy.zones-geometry
function battleMarchMeeting(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const x = east - inMm(11);
  const y = inMm(7.5);
  return zonesOnly(
    rect(ZONE_A, "a", [-east, x], [y, north]),
    rect(ZONE_B, "b", [-x, east], [-north, -y]),
  );
}

// req: deploy.zones-geometry
function opposedFlanks(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const y = inMm(3);
  return zonesOnly(
    poly(ZONE_A, "a", [
      { x: -east, y },
      { x: east, y: north },
      { x: -east, y: north },
    ]),
    poly(ZONE_B, "b", [
      { x: -east, y: -north },
      { x: east, y: -north },
      { x: east, y: -y },
    ]),
  );
}

// req: deploy.zones-geometry
function outflank(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  return zonesOnly(
    poly(ZONE_A, "a", [
      { x: -east, y: -north },
      { x: 0, y: north },
      { x: -east, y: north },
    ]),
    poly(ZONE_B, "b", [
      { x: 0, y: -north },
      { x: east, y: -north },
      { x: east, y: north },
    ]),
  );
}

// req: deploy.zones-geometry
// (190.5·cos θ, 190.5·sin θ) for θ = 180°, 175°, …, 90°, rounded to 0.1 mm: a literal table so
// every peer gets the same points whatever its engine's trig.
export const CLOSE_ENCOUNTER_ARC: readonly PlanePoint[] = [
  { x: -190.5, y: 0 },
  { x: -189.8, y: 16.6 },
  { x: -187.6, y: 33.1 },
  { x: -184, y: 49.3 },
  { x: -179, y: 65.2 },
  { x: -172.7, y: 80.5 },
  { x: -165, y: 95.2 },
  { x: -156, y: 109.3 },
  { x: -145.9, y: 122.5 },
  { x: -134.7, y: 134.7 },
  { x: -122.5, y: 145.9 },
  { x: -109.3, y: 156 },
  { x: -95.2, y: 165 },
  { x: -80.5, y: 172.7 },
  { x: -65.2, y: 179 },
  { x: -49.3, y: 184 },
  { x: -33.1, y: 187.6 },
  { x: -16.6, y: 189.8 },
  { x: 0, y: 190.5 },
];

// req: deploy.zones-geometry
function closeEncounter(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const outline = [
    { x: -east, y: north },
    { x: -east, y: 0 },
    ...CLOSE_ENCOUNTER_ARC,
    { x: 0, y: north },
  ];
  return zonesOnly(
    poly(ZONE_A, "a", outline),
    poly(
      ZONE_B,
      "b",
      outline.map(({ x, y }) => ({ x: -x, y: -y })),
    ),
  );
}

// req: deploy.triumph-zones
function triumphZones(size: Size): Layout {
  const { x: east, y: north } = edge(size);
  const depth = 160;
  return {
    zones: [
      rect(ZONE_A, "a", [-east, east], [north - depth, north]),
      rect(ZONE_B, "b", [-east, east], [-north, -north + depth]),
    ],
    lines: gridLines(size, 3, 2),
  };
}

function map(id: string, name: string, layout: (size: Size) => Layout): MapDef {
  return { id, name, mirrorable: false, layout };
}

function mirrorableMap(id: string, name: string, layout: (size: Size) => Layout): MapDef {
  return { id, name, mirrorable: true, layout };
}

// req: deploy.catalog
export const MAP_GROUPS: readonly MapGroup[] = [
  {
    id: "the-old-world",
    name: "The Old World",
    size: "6x4-ft",
    maps: [
      map("tow-open-battle", "Open Battle", (size) => northSouthStrips(size, 12)),
      map("tow-flank-attack", "Flank Attack", flankAttack),
      mirrorableMap("tow-meeting-engagement", "Meeting Engagement", diagonalMeeting),
      map("tow-mountain-pass", "Mountain Pass", (size) => westEastStrips(size, 12)),
      map("tow-break-point", "Break Point", breakPoint),
      map("tow-command-and-control", "Command and Control", (size) => northSouthStrips(size, 12)),
    ],
  },
  {
    id: "battle-march",
    name: "Battle March",
    size: "battle-march",
    maps: [
      map("bm-pitched-battle", "Pitched Battle", (size) => northSouthStrips(size, 7.5)),
      mirrorableMap("bm-close-encounter", "Close Encounter", closeEncounter),
      mirrorableMap("bm-opposed-flanks", "Opposed Flanks", opposedFlanks),
      mirrorableMap("bm-meeting-engagement", "Meeting Engagement", battleMarchMeeting),
      map("bm-mountain-pass", "Mountain Pass", (size) => westEastStrips(size, 11)),
      mirrorableMap("bm-outflank", "Outflank", outflank),
    ],
  },
  {
    id: "triumph",
    name: "Triumph!",
    size: "triumph",
    maps: [
      map("triumph-terrain-boxes", "Terrain boxes", (size) => ({
        zones: [],
        lines: gridLines(size, 3, 2),
      })),
      map("triumph-zones", "Deployment zones", triumphZones),
    ],
  },
  {
    id: "grids",
    name: "Grids",
    maps: [
      map("grid-halves", "Halves", (size) => ({ zones: [], lines: gridLines(size, 1, 2) })),
      map("grid-thirds", "Thirds", (size) => ({ zones: [], lines: gridLines(size, 3, 1) })),
      map("grid-quarters", "Quarters", (size) => ({ zones: [], lines: gridLines(size, 2, 2) })),
      map("grid-3x2", "3 × 2", (size) => ({ zones: [], lines: gridLines(size, 3, 2) })),
      map("grid-3x3", "3 × 3", (size) => ({ zones: [], lines: gridLines(size, 3, 3) })),
    ],
  },
];

function mirrorPoint({ x, y }: PlanePoint): PlanePoint {
  return { x: x === 0 ? 0 : -x, y };
}

// req: deploy.mirror
export function mirror(layout: Layout): Layout {
  return {
    zones: layout.zones.map((zone) => ({ ...zone, outline: zone.outline.map(mirrorPoint) })),
    lines: layout.lines.map((line) => ({ from: mirrorPoint(line.from), to: mirrorPoint(line.to) })),
  };
}

// req: deploy.state
export function withIds(layout: Layout, newId: () => EntityId): Deployment {
  return {
    zones: layout.zones.map((zone) => ({ id: newId(), ...zone })),
    lines: layout.lines.map((line) => ({ id: newId(), ...line })),
  };
}
