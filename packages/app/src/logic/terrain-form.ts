import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import {
  type Outline,
  TERRAIN_KINDS,
  type TerrainKind,
} from "@wargaming/core/model/terrain-kinds.ts";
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

export type TerrainFormFields = AreaFormFields | PathFormFields;
export type TerrainFormField = "width" | "depth" | "height";
export type TerrainFormErrors = Partial<Record<TerrainFormField, string>>;

/** The size a terrain form describes, in whole mm: an area's, or a path's width. */
export type TerrainFormSize = AreaSize | { type: "path"; width: number };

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

const UNIT_LABEL: Record<Units, string> = { in: "in.", cm: "cm.", mu: "MU." };

// req: terrain-form.validation
export function areaSizeError(units: Units): string {
  return `Enter a size from ${rangeText(AREA_SIZE_RANGE[units], units)}`;
}

// req: terrain-form.validation
export function heightError(units: Units): string {
  return `Enter a height from ${rangeText(HEIGHT_RANGE[units], units)}`;
}

// req: terrain-form.validation
export function pathWidthError(units: Units): string {
  return `Enter a width from ${rangeText(PATH_WIDTH_RANGE[units], units)}`;
}

function rangeText({ min, max }: Range, units: Units): string {
  return `${min} to ${max} ${UNIT_LABEL[units]}`;
}

// req: gallery.area
// req: gallery.path
/** The fields filled with the kind's default size, or null for a model, which has none. */
export function terrainFormDefaults(kind: TerrainKind, units: Units): TerrainFormFields | null {
  const definition = TERRAIN_KINDS[kind];
  if (definition.type === "model") {
    return null;
  }
  const size: TerrainFormSize =
    definition.type === "area"
      ? { type: "area", ...definition.size }
      : { type: "path", width: definition.size.width };
  return terrainFormFields(size, units);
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
  const fields: AreaFormFields = {
    type: "area",
    outline: size.outline,
    width: text(size.width),
    depth: text(size.depth),
  };
  return size.height === undefined ? fields : { ...fields, height: text(size.height) };
}

// req: terrain-form.validation
/** The size the fields describe in whole mm, or the message of each bad field. */
export function readTerrainForm(fields: TerrainFormFields, units: Units): TerrainFormResult {
  return fields.type === "path" ? readPathForm(fields, units) : readAreaForm(fields, units);
}

function readPathForm(fields: PathFormFields, units: Units): TerrainFormResult {
  const width = valueIn(fields.width, PATH_WIDTH_RANGE[units]);
  if (width === undefined) {
    return { errors: { width: pathWidthError(units) }, size: null };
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
  if (before.type === "path" || after.type === "path") {
    return before.type !== after.type || before.width !== after.width;
  }
  return (
    before.outline !== after.outline ||
    before.width !== after.width ||
    before.depth !== after.depth ||
    before.height !== after.height
  );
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
  if (before.type === "path" || after.type === "path") {
    return before.type === after.type && kept("width") ? before : after;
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
  if (fields.type === "area") {
    return fields[field];
  }
  return field === "width" ? fields.width : undefined;
}
