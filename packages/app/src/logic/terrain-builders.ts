import { cosF, sinF } from "@wargaming/core/model/trig.ts";
import { type ModelPart, NATURE, type ProceduralBuilder, part, SPACE } from "./terrain-catalog.ts";

export type BlockMaterial =
  "stone" | "steel" | "container-red" | "container-blue" | "gravel" | "ford-stone";

/**
 * A box of a built model at facing 0, in the model's own units: `centre` across (x) and along
 * (y) the facing, its bottom at `lift`.
 */
export type Block = {
  centre: { x: number; y: number };
  lift: number;
  size: { width: number; depth: number; height: number };
  material: BlockMaterial;
};

/** A model built from files placed like a recipe's parts, and boxes. */
export type BuiltModel = { parts: ModelPart[]; blocks: Block[] };

function block(
  material: BlockMaterial,
  [x, y, lift]: [number, number, number],
  [width, depth, height]: [number, number, number],
): Block {
  return { centre: { x, y }, lift, size: { width, depth, height }, material };
}

function lifted(file: string, x: number, y: number, lift: number, turn = 0, scale = 1): ModelPart {
  return { ...part(file, x, y, turn, scale), lift };
}

const PLINTH_STEP = 0.08;
const COLUMN_XS = [-0.75, -0.25, 0.25, 0.75];
const COLUMN_YS = [-0.5, 0.5];
const DAMAGED_COLUMNS = new Set([1, 6]);

// req: terrain.looks
/** A stepped plinth with two rows of four columns, two of them broken. */
export function ruinedTemple(): BuiltModel {
  const top = 2 * PLINTH_STEP;
  const columns = COLUMN_YS.flatMap((y) => COLUMN_XS.map((x) => ({ x, y })));
  return {
    blocks: [
      block("stone", [0, 0, 0], [2, 1.4, PLINTH_STEP]),
      block("stone", [0, 0, PLINTH_STEP], [1.84, 1.24, PLINTH_STEP]),
    ],
    parts: columns.map(({ x, y }, i) =>
      lifted(
        `${NATURE}/${DAMAGED_COLUMNS.has(i) ? "statue_columnDamaged" : "statue_column"}.glb`,
        x,
        y,
        top,
      ),
    ),
  };
}

const MENHIRS = ["B", "C", "D", "G", "H", "I", "J"];
const RING_RADIUS = 1;

// req: terrain.looks
/** Seven menhirs in a ring, each turned to face its centre. */
export function standingStones(): BuiltModel {
  return {
    blocks: [],
    parts: MENHIRS.map((letter, i) => {
      const turn = Math.round((3600 * i) / MENHIRS.length);
      const x = RING_RADIUS * sinF(turn);
      const y = RING_RADIUS * cosF(turn);
      return part(`${NATURE}/stone_tall${letter}.glb`, x, y, turn);
    }),
  };
}

const MAST_HEIGHT = 1.6;
const MAST_HALF_SPAN = 0.25;
const PAD_HEIGHT = 0.06;
const LEG = 0.05;
const BRACE = 0.03;
const BRACE_LEVELS = [0.3, 0.7, 1.1, 1.5];
const DECK_HEIGHT = 0.04;

function mastLegs(): Block[] {
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => [sx, sy] as const));
  return corners.map(([sx, sy]) =>
    block("steel", [sx * MAST_HALF_SPAN, sy * MAST_HALF_SPAN, PAD_HEIGHT], [LEG, LEG, MAST_HEIGHT]),
  );
}

function mastBraces(): Block[] {
  const span = 2 * MAST_HALF_SPAN;
  return BRACE_LEVELS.flatMap((level) =>
    [-MAST_HALF_SPAN, MAST_HALF_SPAN].flatMap((side) => [
      block("steel", [0, side, PAD_HEIGHT + level], [span, BRACE, BRACE]),
      block("steel", [side, 0, PAD_HEIGHT + level], [BRACE, span, BRACE]),
    ]),
  );
}

// req: terrain.looks
/** A lattice mast of four legs and braces on a pad, with a deck and the dish on top. */
export function commsTower(): BuiltModel {
  const deck = PAD_HEIGHT + MAST_HEIGHT;
  return {
    blocks: [
      block("stone", [0, 0, 0], [0.7, 0.7, PAD_HEIGHT]),
      ...mastLegs(),
      ...mastBraces(),
      block("steel", [0, 0, deck], [0.6, 0.6, DECK_HEIGHT]),
    ],
    parts: [lifted(`${SPACE}/satelliteDish_large.glb`, 0, 0, deck + DECK_HEIGHT, 0, 0.8)],
  };
}

// An ISO 20 ft container, in metres.
const CONTAINER = { length: 6.06, width: 2.44, height: 2.59 };
const RIB_STEP = 0.4;
const RIB = { width: 0.1, depth: 0.04 };
const RIB_COUNT = 15;

function container(material: BlockMaterial, lift: number): Block[] {
  const { length, width, height } = CONTAINER;
  const face = width / 2 + RIB.depth / 2;
  const ribXs = Array.from({ length: RIB_COUNT }, (_, i) => (i - (RIB_COUNT - 1) / 2) * RIB_STEP);
  const ribs = ribXs.flatMap((x) =>
    [-face, face].map((y) =>
      block(material, [x, y, lift + 0.1], [RIB.width, RIB.depth, height - 0.2]),
    ),
  );
  return [block(material, [0, 0, lift], [length, width, height]), ...ribs];
}

// req: terrain.looks
/** Two ISO containers stacked, each ribbed along its long sides. */
export function containers(): BuiltModel {
  return {
    blocks: [...container("container-red", 0), ...container("container-blue", CONTAINER.height)],
    parts: [],
  };
}

// A ford's bed is 1 × 3 units, the ratio of its 20 × 60 mm footprint.
const FORD_BED = { width: 1, depth: 3, height: 0.04 };
const FORD_STONE = { width: 0.28, depth: 0.24, height: 0.08 };
const FORD_STONE_ROWS = 6;
const FORD_STONE_SWAY = 0.2;

// req: terrain.looks
/** A shallow crossing: a gravel bed along the facing with a zigzag of flat stones on it. */
export function ford(): BuiltModel {
  const rowStep = FORD_BED.depth / FORD_STONE_ROWS;
  const stones = Array.from({ length: FORD_STONE_ROWS }, (_, row) => {
    const y = (row + 0.5) * rowStep - FORD_BED.depth / 2;
    const x = row % 2 === 0 ? -FORD_STONE_SWAY : FORD_STONE_SWAY;
    const { width, depth, height } = FORD_STONE;
    return block("ford-stone", [x, y, FORD_BED.height], [width, depth, height]);
  });
  const { width, depth, height } = FORD_BED;
  return { blocks: [block("gravel", [0, 0, 0], [width, depth, height]), ...stones], parts: [] };
}

// req: terrain.looks
export const MODEL_BUILDERS: Record<ProceduralBuilder, () => BuiltModel> = {
  "ruined-temple": ruinedTemple,
  "standing-stones": standingStones,
  "comms-tower": commsTower,
  containers,
  ford,
};
