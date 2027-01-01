import type { TableSetup } from "@wargaming/core/commands/table-setup.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Size } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  MAP_GROUPS,
  type MapDef,
  type MapGroup,
  mirror,
  SIZE_PRESETS,
  type SizePreset,
  type SizePresetId,
  withIds,
} from "@wargaming/core/table-setup.ts";
import { PACKS } from "./packs/index.ts";
import type { Pack } from "./packs/pack.ts";
import { type Range, valueIn } from "./terrain-form.ts";
import { toTenths, toWholeMm, type Units } from "./units.ts";

export type SizeChoice = SizePresetId | "custom";
export type DeploymentChoice = "keep" | "none" | string;

/** The dialog's fields; Width and Depth as the text shown, in the units. */
export type TableSetupForm = {
  size: SizeChoice;
  width: string;
  depth: string;
  deployment: DeploymentChoice;
  mirror: boolean;
};

export type TableSetupFormEvent =
  | { type: "size"; size: SizeChoice; units: Units }
  | { type: "width"; text: string }
  | { type: "depth"; text: string }
  | { type: "deployment"; deployment: DeploymentChoice; units: Units }
  | { type: "mirror"; checked: boolean };

export type TableSetupFormErrors = Partial<Record<"width" | "depth", string>>;

type CatalogMap = { group: MapGroup; map: MapDef };

// req: pack.table-setup
const TABLE_SIZE_RANGE: Record<Units, Range> = {
  in: { min: 12, max: 141 },
  cm: { min: 30, max: 360 },
  mu: { min: 15, max: 180 },
};

const UNIT_LABEL: Record<Units, string> = { in: "in", cm: "cm", mu: "MU" };

// req: setup.dialog-validation, pack.table-setup
export function tableSizeError(units: Units): string {
  const { min, max } = TABLE_SIZE_RANGE[units];
  return `Enter a size from ${min} to ${max} ${UNIT_LABEL[units]}.`;
}

// req: pack.table-setup
/** The size presets the pack offers, in catalogue order. */
export function packSizePresets(pack: Pack): readonly SizePreset[] {
  return SIZE_PRESETS.filter(({ id }) => pack.sizes.includes(id));
}

// req: pack.table-setup
/** The map groups the pack offers, in catalogue order. */
export function packMapGroups(pack: Pack): readonly MapGroup[] {
  return MAP_GROUPS.filter(({ id }) => pack.mapGroups.includes(id));
}

// req: setup.dialog, pack.table-setup
/** The pack's preset matching the table's size, else Custom; Keep current when there is a deployment. */
export function initialForm(game: GameState, units: Units): TableSetupForm {
  const { width, depth } = game.table;
  const preset = packSizePresets(PACKS[gameOf(game)]).find(
    (each) => each.width === width && each.depth === depth,
  );
  return {
    size: preset?.id ?? "custom",
    ...sizeFields(game.table, units),
    deployment: keepAvailable(game) ? "keep" : "none",
    mirror: false,
  };
}

// req: setup.dialog-choices
export function reduceForm(form: TableSetupForm, event: TableSetupFormEvent): TableSetupForm {
  switch (event.type) {
    case "size":
      return withSize(form, event.size, event.units);
    case "width":
      return { ...form, width: event.text };
    case "depth":
      return { ...form, depth: event.text };
    case "deployment":
      return withDeployment(form, event.deployment, event.units);
    case "mirror":
      return { ...form, mirror: event.checked && mirrorEnabled(form) };
  }
}

function withSize(form: TableSetupForm, size: SizeChoice, units: Units): TableSetupForm {
  const preset = SIZE_PRESETS.find((each) => each.id === size);
  return preset === undefined ? { ...form, size } : { ...form, size, ...sizeFields(preset, units) };
}

function withDeployment(
  form: TableSetupForm,
  deployment: DeploymentChoice,
  units: Units,
): TableSetupForm {
  const chosen = { ...form, deployment, mirror: false };
  const size = catalogMap(deployment)?.group.size;
  return size === undefined ? chosen : withSize(chosen, size, units);
}

function sizeFields({ width, depth }: Size, units: Units): Pick<TableSetupForm, "width" | "depth"> {
  return { width: lengthText(width, units), depth: lengthText(depth, units) };
}

function lengthText(mm: number, units: Units): string {
  return toTenths(mm, units).toFixed(1);
}

// req: setup.dialog
export function widthEnabled(form: TableSetupForm): boolean {
  return form.size === "custom";
}

// req: setup.dialog-choices
export function mirrorEnabled(form: TableSetupForm): boolean {
  return catalogMap(form.deployment)?.map.mirrorable ?? false;
}

// req: setup.dialog
export function keepAvailable(game: GameState): boolean {
  return game.deployment !== undefined;
}

function catalogMap(deployment: DeploymentChoice): CatalogMap | undefined {
  for (const group of MAP_GROUPS) {
    const map = group.maps.find((each) => each.id === deployment);
    if (map !== undefined) {
      return { group, map };
    }
  }
  return undefined;
}

// req: setup.dialog-validation
/** The message of each bad Width or Depth; only a custom size is typed. */
export function fieldErrors(form: TableSetupForm, units: Units): TableSetupFormErrors {
  if (!widthEnabled(form)) {
    return {};
  }
  const range = TABLE_SIZE_RANGE[units];
  const errors: TableSetupFormErrors = {};
  if (valueIn(form.width, range) === undefined) {
    errors.width = tableSizeError(units);
  }
  if (valueIn(form.depth, range) === undefined) {
    errors.depth = tableSizeError(units);
  }
  return errors;
}

// req: setup.dialog-validation
/** Whether "Apply" is enabled: no field shows a message. */
export function canApply(form: TableSetupForm, units: Units): boolean {
  return Object.keys(fieldErrors(form, units)).length === 0;
}

// req: setup.dialog-apply
/** The `table.setup` args the form chooses, or null when it is invalid or changes nothing. */
export function setupCommand(
  form: TableSetupForm,
  game: GameState,
  units: Units,
  newId: () => EntityId,
): TableSetup["args"] | null {
  const size = chosenSize(form, game, units);
  if (size === null) {
    return null;
  }
  const sameSize = size.width === game.table.width && size.depth === game.table.depth;
  const keeps = form.deployment === "keep" || (form.deployment === "none" && !keepAvailable(game));
  if (sameSize && keeps) {
    return null;
  }
  const deployment = chosenDeployment(form, game, size, newId);
  return deployment === undefined ? size : { ...size, deployment };
}

// req: setup.dialog-validation
/** The size in whole mm; a custom length still as it was shown keeps the table's exact mm. */
function chosenSize(form: TableSetupForm, game: GameState, units: Units): Size | null {
  const preset = SIZE_PRESETS.find((each) => each.id === form.size);
  if (preset !== undefined) {
    return { width: preset.width, depth: preset.depth };
  }
  if (!canApply(form, units)) {
    return null;
  }
  const length = (text: string, current: number) =>
    text.trim() === lengthText(current, units) ? current : toWholeMm(Number(text), units);
  return {
    width: length(form.width, game.table.width),
    depth: length(form.depth, game.table.depth),
  };
}

function chosenDeployment(
  form: TableSetupForm,
  game: GameState,
  size: Size,
  newId: () => EntityId,
): TableSetup["args"]["deployment"] {
  if (form.deployment === "keep") {
    return game.deployment;
  }
  const chosen = catalogMap(form.deployment);
  if (chosen === undefined) {
    return undefined;
  }
  const layout = chosen.map.layout(size);
  return withIds(form.mirror && chosen.map.mirrorable ? mirror(layout) : layout, newId);
}
