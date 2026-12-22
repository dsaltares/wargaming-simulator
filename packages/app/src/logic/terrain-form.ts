import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import {
  type Outline,
  TERRAIN_KINDS,
  type TerrainKind,
} from "@wargaming/core/model/terrain-kinds.ts";
import { type MuLimit, TRIUMPH_COAST_EDGES, triumphTerrain } from "./triumph/terrain.ts";
import { toTenths, toWholeMm, type Units } from "./units.ts";

/** An area's fields as typed; only a hill has a Height. */
export type AreaFormFields = {
  type: "area";
  outline: Outline;
  width: string;
  depth: string;
  height?: string;
};

/** A path's Width field as typed. */
export type PathFormFields = { type: "path"; width: string };

/** A coast's Depth field as typed; its width is its table edge's length. */
export type CoastFormFields = { type: "coast"; depth: string };

export type TerrainFormFields = AreaFormFields | PathFormFields | CoastFormFields;
export type TerrainFormField = "width" | "depth" | "height";
export type TerrainFormErrors = Partial<Record<TerrainFormField, string>>;

/** The size a terrain form describes, in whole mm: an area's, a path's width, or a coast's depth. */
export type TerrainFormSize =
  AreaSize | { type: "path"; width: number } | { type: "coast"; depth: number };

export type TerrainFormResult = { errors: TerrainFormErrors; size: TerrainFormSize | null };

export type Range = { min: number; max: number };

// req: pack.terrain-ranges
const AREA_SIZE_RANGE: Record<Units, Range> = {
  in: { min: 2, max: 48 },
  cm: { min: 5, max: 120 },
  mu: { min: 2.5, max: 60 },
};
const HEIGHT_RANGE: Record<Units, Range> = {
  in: { min: 0.4, max: 6 },
  cm: { min: 1, max: 15 },
  mu: { min: 0.5, max: 7.5 },
};
const PATH_WIDTH_RANGE: Record<Units, Range> = {
  in: { min: 0.4, max: 12 },
  cm: { min: 1, max: 30 },
  mu: { min: 0.5, max: 15 },
};

// req: gallery.coast, pack.terrain-ranges
const COAST_DEPTH_RANGE: Record<Units, Range> = {
  in: { min: 0.8, max: 12 },
  cm: { min: 2, max: 30 },
  mu: { min: 1.5, max: 3 },
};

// req: gallery.coast
/** The edges a coast's Edge field offers in a Generic game, the first one chosen. */
export const COAST_EDGES: readonly TableEdge[] = ["left", "right", "far", "near"];

// req: gallery.coast
// req: gallery.coast, pack.terrain-ranges
/** The edges a coast's Edge field offers in the game, the first one chosen. */
export function coastEdges(gameId: GameId): readonly TableEdge[] {
  return triumphTerrain(gameId, "coast") === undefined ? COAST_EDGES : TRIUMPH_COAST_EDGES;
}

/** The ranges a path's Width and a coast's Depth are checked against, in the units typed. */
export type TerrainLimits = { pathWidth: Range; coastDepth: Range };

// req: terrain-form.validation
export function genericLimits(units: Units): TerrainLimits {
  return { pathWidth: PATH_WIDTH_RANGE[units], coastDepth: COAST_DEPTH_RANGE[units] };
}

// req: pack.terrain-ranges
/** The kind's limits in the game: Triumph!'s for its streams, roads and coasts, else the units'. */
export function terrainLimits(gameId: GameId, kind: TerrainKind, units: Units): TerrainLimits {
  const triumph = triumphTerrain(gameId, kind);
  const generic = genericLimits(units);
  return {
    pathWidth: triumph?.width ?? generic.pathWidth,
    coastDepth: triumph?.depth ?? generic.coastDepth,
  };
}

// req: gallery.coast
export const EDGE_NAMES: Record<TableEdge, string> = {
  left: "Left",
  right: "Right",
  far: "Far",
  near: "Near",
};

const UNIT_LABEL: Record<Units, string> = { in: "in.", cm: "cm.", mu: "MU." };

// req: terrain-form.validation
export function areaSizeError(units: Units): string {
  return `Enter a size from ${rangeText(AREA_SIZE_RANGE[units], units)}`;
}

// req: terrain-form.validation
export function heightError(units: Units): string {
  return `Enter a height from ${rangeText(HEIGHT_RANGE[units], units)}`;
}

// req: terrain-form.validation, pack.terrain-ranges
export function pathWidthError(units: Units, range = PATH_WIDTH_RANGE[units]): string {
  return `Enter a width from ${rangeText(range, units)}`;
}

// req: gallery.coast, pack.terrain-ranges
export function coastDepthError(units: Units, range = COAST_DEPTH_RANGE[units]): string {
  return `Enter a depth from ${rangeText(range, units)}`;
}

function rangeText({ min, max }: Range, units: Units): string {
  return `${min} to ${max} ${UNIT_LABEL[units]}`;
}

// req: gallery.area
// req: gallery.path
// req: gallery.coast
// req: pack.terrain-ranges
/** The fields filled with the kind's starting size in the game, or null for a model, which has none. */
export function terrainFormDefaults(
  kind: TerrainKind,
  units: Units,
  gameId: GameId = "generic",
): TerrainFormFields | null {
  const fields = kindDefaults(kind, units);
  const triumph = triumphTerrain(gameId, kind);
  if (fields?.type === "path" && triumph?.width !== undefined) {
    return { type: "path", width: startText(triumph.width) };
  }
  if (fields?.type === "coast" && triumph?.depth !== undefined) {
    return { type: "coast", depth: startText(triumph.depth) };
  }
  return fields;
}

function startText({ start }: MuLimit): string {
  return start.toFixed(1);
}

function kindDefaults(kind: TerrainKind, units: Units): TerrainFormFields | null {
  const definition = TERRAIN_KINDS[kind];
  if (definition.type === "model") {
    return null;
  }
  if (definition.type === "path") {
    return terrainFormFields({ type: "path", width: definition.size.width }, units);
  }
  const { outline, depth } = definition.size;
  return terrainFormFields(
    outline === "shore" ? { type: "coast", depth } : { type: "area", ...definition.size },
    units,
  );
}

// req: gallery.area
// req: gallery.path
// req: terrain-edit.dialog
/** The fields showing `size` in the units with one decimal. */
export function terrainFormFields(size: TerrainFormSize, units: Units): TerrainFormFields {
  const text = (mm: number) => toTenths(mm, units).toFixed(1);
  if (size.type === "path") {
    return { type: "path", width: text(size.width) };
  }
  if (size.type === "coast") {
    return { type: "coast", depth: text(size.depth) };
  }
  const fields: AreaFormFields = {
    type: "area",
    outline: size.outline,
    width: text(size.width),
    depth: text(size.depth),
  };
  return size.height === undefined ? fields : { ...fields, height: text(size.height) };
}

// req: terrain-form.validation, pack.terrain-ranges
/** The size the fields describe in whole mm, or the message of each bad field. */
export function readTerrainForm(
  fields: TerrainFormFields,
  units: Units,
  limits: TerrainLimits = genericLimits(units),
): TerrainFormResult {
  switch (fields.type) {
    case "path":
      return readPathForm(fields, units, limits.pathWidth);
    case "coast":
      return readCoastForm(fields, units, limits.coastDepth);
    case "area":
      return readAreaForm(fields, units);
  }
}

function readCoastForm(fields: CoastFormFields, units: Units, range: Range): TerrainFormResult {
  const depth = valueIn(fields.depth, range);
  if (depth === undefined) {
    return { errors: { depth: coastDepthError(units, range) }, size: null };
  }
  return { errors: {}, size: { type: "coast", depth: toWholeMm(depth, units) } };
}

function readPathForm(fields: PathFormFields, units: Units, range: Range): TerrainFormResult {
  const width = valueIn(fields.width, range);
  if (width === undefined) {
    return { errors: { width: pathWidthError(units, range) }, size: null };
  }
  return { errors: {}, size: { type: "path", width: toWholeMm(width, units) } };
}

function readAreaForm(fields: AreaFormFields, units: Units): TerrainFormResult {
  const width = valueIn(fields.width, AREA_SIZE_RANGE[units]);
  const depth = valueIn(fields.depth, AREA_SIZE_RANGE[units]);
  const height =
    fields.height === undefined ? undefined : valueIn(fields.height, HEIGHT_RANGE[units]);
  const errors = withoutUndefined({
    width: width === undefined ? areaSizeError(units) : undefined,
    depth: depth === undefined ? areaSizeError(units) : undefined,
    height: fields.height !== undefined && height === undefined ? heightError(units) : undefined,
  });
  if (width === undefined || depth === undefined || Object.keys(errors).length > 0) {
    return { errors, size: null };
  }
  const size: AreaSize = {
    type: "area",
    outline: fields.outline,
    width: toWholeMm(width, units),
    depth: toWholeMm(depth, units),
  };
  return {
    errors,
    size: height === undefined ? size : { ...size, height: toWholeMm(height, units) },
  };
}

// req: terrain-form.validation
/** Whether "Add", "Draw" or "Save" is enabled: no field shows a message. */
export function canConfirm(result: TerrainFormResult): boolean {
  return result.size !== null;
}

// req: terrain-edit.dialog
/** Whether "Save" has a change to apply: any value of the size differs. */
export function changed(before: TerrainFormSize, after: TerrainFormSize): boolean {
  const afterValues = sizeValues(after);
  return (
    before.type !== after.type || sizeValues(before).some((value, i) => value !== afterValues[i])
  );
}

function sizeValues(size: TerrainFormSize): (string | number | undefined)[] {
  switch (size.type) {
    case "path":
      return [size.width];
    case "coast":
      return [size.depth];
    case "area":
      return [size.outline, size.width, size.depth, size.height];
  }
}

/** The number with at most one decimal, within the range, that `text` holds. */
export function valueIn(text: string, { min, max }: Range): number | undefined {
  if (!/^[0-9]+(\.[0-9])?$/.test(text.trim())) {
    return undefined;
  }
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}

function withoutUndefined(errors: TerrainFormErrors): TerrainFormErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as TerrainFormErrors;
}

// req: terrain-edit.dialog
/** The size the fields describe, keeping the piece's exact mm for each field still as it was shown. */
export function editedSize(
  before: TerrainFormSize,
  shown: TerrainFormFields,
  fields: TerrainFormFields,
  after: TerrainFormSize,
): TerrainFormSize {
  const kept = (field: TerrainFormField) => fieldText(shown, field) === fieldText(fields, field);
  if (before.type !== "area" || after.type !== "area") {
    const field = before.type === "path" ? "width" : "depth";
    return before.type === after.type && kept(field) ? before : after;
  }
  const height = kept("height") ? before.height : after.height;
  return {
    ...after,
    width: kept("width") ? before.width : after.width,
    depth: kept("depth") ? before.depth : after.depth,
    ...(height === undefined ? {} : { height }),
  };
}

function fieldText(fields: TerrainFormFields, field: TerrainFormField): string | undefined {
  switch (fields.type) {
    case "area":
      return fields[field];
    case "path":
      return field === "width" ? fields.width : undefined;
    case "coast":
      return field === "depth" ? fields.depth : undefined;
  }
}
