import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import {
  categoryOf,
  hasFlatSide,
  type Outline,
  TERRAIN_KINDS,
  type TerrainKind,
} from "@wargaming/core/model/terrain-kinds.ts";
import {
  type AreaFormFields,
  editedSize,
  heightError,
  type Range,
  type TerrainFormResult,
  valueIn,
  withoutUndefined,
} from "#/logic/terrain-form.ts";
import { toTenths, toWholeMm } from "#/logic/units.ts";
import {
  areaLimits,
  legalAreaSize,
  MIN_ACROSS,
  type MuLimit,
  type TriumphAreaShape,
  type TriumphAreaSize,
  type TriumphSizeChoice,
  triumphTerrain,
  wideEnoughAcross,
} from "./terrain.ts";

/** A Triumph! area's fields as typed; `outline` is the one an Ordinary area has. */
export type TriumphAreaFields = TriumphSizeChoice & {
  outline: Outline;
  width: string;
  depth: string;
  height?: string;
};

// req: pack.terrain-fields
export const SIZE_NAMES: Record<TriumphAreaSize, string> = { small: "Small", large: "Large" };
export const SHAPE_NAMES: Record<TriumphAreaShape, string> = {
  ordinary: "Ordinary",
  edge: "Edge",
};
/** The outlines an Ordinary area offers. */
export const ORDINARY_OUTLINES: readonly Outline[] = [
  "oval",
  "rounded-rect",
  "blob-1",
  "blob-2",
  "blob-3",
];

const HEIGHT_RANGE: Range = { min: 0.5, max: 7.5 };
const START_HEIGHT = 1;
const STEEP_HILL_START_HEIGHT = 1.5;

// req: pack.terrain-fields
/** Whether the kind's area is sized with Triumph!'s fields in the game; a coast has its own. */
export function usesTriumphAreaForm(gameId: GameId, kind: TerrainKind): boolean {
  const definition = TERRAIN_KINDS[kind];
  return (
    triumphTerrain(gameId, kind) !== undefined &&
    definition.type === "area" &&
    !hasFlatSide(definition.size.outline)
  );
}

function defaultOutline(kind: TerrainKind): Outline {
  const definition = TERRAIN_KINDS[kind];
  return definition.type === "area" ? definition.size.outline : "oval";
}

function text(mu: number): string {
  return mu.toFixed(1);
}

// req: pack.terrain-fields
/** A new piece's fields: Small, Ordinary, the kind's outline, and a hill's starting Height. */
export function triumphAreaDefaults(kind: TerrainKind): TriumphAreaFields {
  const fields = withStartSize({
    size: "small",
    shape: "ordinary",
    outline: defaultOutline(kind),
    width: "",
    depth: "",
  });
  const height = startHeight(kind);
  return height === undefined ? fields : { ...fields, height: text(height) };
}

// req: pack.terrain-fields
/** A hill's starting Height in MU, or undefined for a kind with no height. */
export function startHeight(kind: TerrainKind): number | undefined {
  if (categoryOf(kind) !== "hill") {
    return undefined;
  }
  return kind === "steep-hill" ? STEEP_HILL_START_HEIGHT : START_HEIGHT;
}

function withStartSize(fields: TriumphAreaFields): TriumphAreaFields {
  const { width, depth } = areaLimits(fields);
  return { ...fields, width: text(width.start), depth: text(depth.start) };
}

// req: pack.terrain-fields
/** The fields with a new Size or Shape, Width and Depth at its starting values. */
export function chooseSizeOrShape(
  fields: TriumphAreaFields,
  choice: Partial<TriumphSizeChoice>,
): TriumphAreaFields {
  return withStartSize({ ...fields, ...choice });
}

// req: pack.terrain-edit
/** The fields showing a piece: Edge for a half oval, and Small when its size is legal as Small. */
export function triumphAreaFields(kind: TerrainKind, piece: AreaSize): TriumphAreaFields {
  const shape: TriumphAreaShape = hasFlatSide(piece.outline) ? "edge" : "ordinary";
  const size: TriumphAreaSize = legalAreaSize(piece, { size: "small", shape }) ? "small" : "large";
  const mu = (mm: number) => text(toTenths(mm, "mu"));
  const fields: TriumphAreaFields = {
    size,
    shape,
    outline: shape === "edge" ? defaultOutline(kind) : piece.outline,
    width: mu(piece.width),
    depth: mu(piece.depth),
  };
  return piece.height === undefined ? fields : { ...fields, height: mu(piece.height) };
}

// req: pack.terrain-sizes
export function widthError({ min, max }: MuLimit): string {
  return `Enter a width from ${min} to ${max} MU.`;
}

// req: pack.terrain-sizes
export function depthError({ min, max }: MuLimit): string {
  return `Enter a depth from ${min} to ${max} MU.`;
}

// req: pack.terrain-across
export function acrossError(size: TriumphAreaSize): string {
  return `Irregular outlines are narrower than their width and depth. This one must be at least ${MIN_ACROSS[size]} MU across.`;
}

// req: pack.terrain-sizes, pack.terrain-across, pack.terrain-ranges
/** The area the fields describe in whole mm, or the message of each bad field. */
export function readTriumphAreaForm(fields: TriumphAreaFields): TerrainFormResult {
  const limits = areaLimits(fields);
  const width = valueIn(fields.width, limits.width);
  const depth = valueIn(fields.depth, limits.depth);
  const height = fields.height === undefined ? undefined : valueIn(fields.height, HEIGHT_RANGE);
  const area =
    width === undefined || depth === undefined
      ? undefined
      : areaOf(fields, toWholeMm(width, "mu"), toWholeMm(depth, "mu"));
  const badDepth = depth === undefined ? depthError(limits.depth) : undefined;
  const errors = withoutUndefined({
    width: width === undefined ? widthError(limits.width) : undefined,
    depth: badDepth ?? tooNarrowError(area, fields.size),
    height: unreadHeightError(fields, height),
  });
  if (area === undefined || Object.keys(errors).length > 0) {
    return { errors, size: null };
  }
  return {
    errors,
    size: height === undefined ? area : { ...area, height: toWholeMm(height, "mu") },
  };
}

// req: pack.terrain-ranges
function unreadHeightError(fields: TriumphAreaFields, height?: number): string | undefined {
  return fields.height !== undefined && height === undefined ? heightError("mu") : undefined;
}

// req: pack.terrain-across
function tooNarrowError(area: AreaSize | undefined, size: TriumphAreaSize): string | undefined {
  return area === undefined || wideEnoughAcross(area, size) ? undefined : acrossError(size);
}

function areaOf(fields: TriumphAreaFields, width: number, depth: number): AreaSize {
  const outline = fields.shape === "edge" ? "half-oval" : fields.outline;
  return { type: "area", outline, width, depth };
}

// req: pack.terrain-edit
/** The size to save, keeping the piece's exact mm for each number still as it was shown. */
export function editedTriumphArea(
  before: AreaSize,
  shown: TriumphAreaFields,
  fields: TriumphAreaFields,
  after: AreaSize,
): AreaSize {
  const edited = editedSize(before, asAreaFields(shown), asAreaFields(fields), after);
  return edited.type === "area" ? edited : after;
}

function asAreaFields({ outline, width, depth, height }: TriumphAreaFields): AreaFormFields {
  const fields: AreaFormFields = { type: "area", outline, width, depth };
  return height === undefined ? fields : { ...fields, height };
}
