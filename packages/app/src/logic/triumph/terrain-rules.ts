import { drawInteger, drawItem, type RandomSource } from "#/logic/dice-draw.ts";
import {
  TRIUMPH_TERRAIN,
  type TriumphAreaShape,
  type TriumphTerrainKind,
} from "#/logic/triumph/terrain.ts";

export const TOPOGRAPHIES = [
  "arable",
  "forest",
  "hilly",
  "steppe",
  "dry",
  "marsh",
  "delta",
] as const;
export type Topography = (typeof TOPOGRAPHIES)[number];

export const TOPOGRAPHY_NAMES: Record<Topography, string> = {
  arable: "Arable",
  forest: "Forest",
  hilly: "Hilly",
  steppe: "Steppe",
  dry: "Dry",
  marsh: "Marsh",
  delta: "Delta",
};

export type TopographyTypes = {
  compulsory: TriumphTerrainKind;
  optional: readonly TriumphTerrainKind[];
};

// req: tgen.types
export const TOPOGRAPHY_TYPES: Record<Topography, TopographyTypes> = {
  arable: {
    compulsory: "village",
    optional: ["river", "steep-hill", "hill", "wood", "wooded-hill", "coast", "rough", "field"],
  },
  forest: { compulsory: "wood", optional: ["river", "marsh", "wooded-hill"] },
  hilly: { compulsory: "steep-hill", optional: ["river", "wood", "wooded-hill"] },
  steppe: { compulsory: "hill", optional: ["river", "rough", "wood"] },
  dry: { compulsory: "rough", optional: ["dunes", "steep-hill", "oasis"] },
  marsh: { compulsory: "marsh", optional: ["wood", "river", "coast"] },
  delta: { compulsory: "coast", optional: ["marsh", "dunes", "village"] },
};

export const LOWEST_SCORE = 2;
export const HIGHEST_SCORE = 12;

// req: tgen.table
const PIECE_COUNTS: Record<Topography, readonly number[]> = {
  arable: [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
  forest: [2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6],
  hilly: [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
  steppe: [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  dry: [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  marsh: [2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6],
  delta: [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
};

// req: tgen.table
export function piecesFor(topography: Topography, score: number): number {
  return PIECE_COUNTS[topography][score - LOWEST_SCORE] as number;
}

// req: tgen.table
export function coastAllowed(score: number): boolean {
  return score === 4 || score === 7 || score === 10;
}

export function topographyKinds(topography: Topography): TriumphTerrainKind[] {
  const { compulsory, optional } = TOPOGRAPHY_TYPES[topography];
  return [compulsory, ...optional];
}

function hasType(topography: Topography, kind: TriumphTerrainKind): boolean {
  return topographyKinds(topography).includes(kind);
}

// req: tgen.types
function limitOf(topography: Topography, kind: TriumphTerrainKind): number {
  const limited =
    kind === "oasis" ||
    kind === "village" ||
    (kind === "hill" && topography === "arable") ||
    (kind === "wood" && topography === "steppe");
  return limited ? 1 : Number.POSITIVE_INFINITY;
}

export type PieceChoice = { kind: TriumphTerrainKind | null; shape: TriumphAreaShape };
export type Water = "stream" | "coast" | null;
export type PiecesChoices = { pieces: PieceChoice[]; large: number; water: Water };
export type Checkbox = { checked: boolean; enabled: boolean };

// req: tgen.water
export function numberedCount(topography: Topography, score: number, water: Water): number {
  return piecesFor(topography, score) - (water === "stream" ? 1 : 0);
}

// req: tgen.pieces
export function firstPieceKind(topography: Topography): TriumphTerrainKind {
  return topography === "delta" ? "marsh" : TOPOGRAPHY_TYPES[topography].compulsory;
}

// req: tgen.pieces
export function startingChoices(topography: Topography, score: number): PiecesChoices {
  const water: Water = topography === "delta" ? "coast" : null;
  const pieces = Array.from({ length: numberedCount(topography, score, water) }, (_, i) => ({
    kind: i === 0 ? firstPieceKind(topography) : null,
    shape: "ordinary" as const,
  }));
  return { pieces, large: 0, water };
}

// req: tgen.pieces
export function hasShape(index: number): boolean {
  return index === 0 || index === 4;
}

// req: tgen.pieces
export function largeMost(topography: Topography, score: number): number {
  return Math.floor(piecesFor(topography, score) / 2);
}

// req: tgen.pieces
export function pieceKinds(topography: Topography): TriumphTerrainKind[] {
  return topographyKinds(topography).filter((kind) => kind !== "river" && kind !== "coast");
}

function countOthers(choices: PiecesChoices, index: number, kind: TriumphTerrainKind): number {
  return choices.pieces.filter((piece, i) => i !== index && piece.kind === kind).length;
}

// req: tgen.pieces, tgen.types
/** The kinds piece `index` may be given: a limit counts the other pieces only. */
export function allowedKinds(
  topography: Topography,
  choices: PiecesChoices,
  index: number,
): TriumphTerrainKind[] {
  return pieceKinds(topography).filter(
    (kind) => countOthers(choices, index, kind) < limitOf(topography, kind),
  );
}

// req: tgen.water
export function coastBox(topography: Topography, score: number, choices: PiecesChoices): Checkbox {
  if (topography === "delta") {
    return { checked: true, enabled: false };
  }
  const offered = hasType(topography, "coast") && coastAllowed(score);
  return {
    checked: offered && choices.water === "coast",
    enabled: offered && choices.water !== "stream",
  };
}

// req: tgen.water
export function streamBox(topography: Topography, score: number, choices: PiecesChoices): Checkbox {
  const offered = hasType(topography, "river") && piecesFor(topography, score) > 1;
  return {
    checked: offered && choices.water === "stream",
    enabled: offered && choices.water !== "coast",
  };
}

// req: tgen.water
/** The choices with the water changed: a stream takes the last numbered piece's place. */
export function withWater(
  topography: Topography,
  score: number,
  choices: PiecesChoices,
  water: Water,
): PiecesChoices {
  const count = numberedCount(topography, score, water);
  const pieces = Array.from(
    { length: count },
    (_, i): PieceChoice => choices.pieces[i] ?? { kind: null, shape: "ordinary" },
  );
  return { ...choices, pieces, water };
}

function brokenLimit(topography: Topography, choices: PiecesChoices): string | null {
  const broken = pieceKinds(topography).find(
    (kind) =>
      choices.pieces.filter((piece) => piece.kind === kind).length > limitOf(topography, kind),
  );
  return broken ? `At most one piece may be ${TRIUMPH_TERRAIN[broken].name}.` : null;
}

function missingCompulsory(topography: Topography, choices: PiecesChoices): string | null {
  const { compulsory } = TOPOGRAPHY_TYPES[topography];
  const present =
    compulsory === "coast"
      ? choices.water === "coast"
      : choices.pieces.some((piece) => piece.kind === compulsory);
  return present ? null : `At least one piece must be ${TRIUMPH_TERRAIN[compulsory].name}.`;
}

// req: tgen.pieces, tgen.types
/** Why the step isn't complete yet, or null when it is. */
export function piecesProblem(topography: Topography, choices: PiecesChoices): string | null {
  if (choices.pieces.some((piece) => piece.kind === null)) {
    return "Every piece needs a type.";
  }
  return brokenLimit(topography, choices) ?? missingCompulsory(topography, choices);
}

function waterOptions(topography: Topography, score: number): Water[] {
  const none = { pieces: [], large: 0, water: null };
  if (topography === "delta") {
    return ["coast"];
  }
  const options: Water[] = [null];
  if (streamBox(topography, score, none).enabled) {
    options.push("stream");
  }
  if (coastBox(topography, score, none).enabled) {
    options.push("coast");
  }
  return options;
}

function pickKinds(topography: Topography, choices: PiecesChoices, random: RandomSource): void {
  const { compulsory } = TOPOGRAPHY_TYPES[topography];
  const pieces = choices.pieces;
  if (compulsory !== "coast") {
    (pieces[drawInteger(pieces.length, random)] as PieceChoice).kind = compulsory;
  }
  pieces.forEach((piece, index) => {
    piece.kind ??= drawItem(allowedKinds(topography, choices, index), random);
  });
}

// req: tgen.pick
export function pickPieces(
  topography: Topography,
  score: number,
  random: RandomSource,
): PiecesChoices {
  const water = drawItem(waterOptions(topography, score), random);
  const count = numberedCount(topography, score, water);
  const pieces = Array.from(
    { length: count },
    (_, i): PieceChoice => ({
      kind: null,
      shape: hasShape(i) ? drawItem(["ordinary", "edge"] as const, random) : "ordinary",
    }),
  );
  const choices = { pieces, large: drawInteger(largeMost(topography, score) + 1, random), water };
  pickKinds(topography, choices, random);
  return choices;
}
