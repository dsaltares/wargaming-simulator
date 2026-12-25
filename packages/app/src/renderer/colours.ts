import type { Theme } from "#/logic/theme.ts";

// req: table.render
export const TABLE_EDGE_COLOUR = "#3a2f25";
export const STAND_COLOUR = "#8a8f98";
export const STAND_FRONT_COLOUR = "#f4f1e8";
// req: select.highlight
export const SELECTION_COLOUR = "#f5b301";
// req: token.panel-focus
/** Distinct from the selection, warning and swap-target colours. */
export const FOCUS_COLOUR = "#7c3aed";
// req: loose.cover-outline
/** Distinct from the selection, warning and focus colours. */
export const COVER_COLOUR = "#0d9488";
// req: measure.ruler
export const MEASURE_COLOUR: Record<Theme, string> = { light: "#0891b2", dark: "#22d3ee" };
// req: unit.coherency-warning
export const WARNING_COLOUR: Record<Theme, string> = { light: "#dc2626", dark: "#f87171" };
// req: dice.tray
export const TRAY_FELT_COLOUR = "#7a2632";
export const TRAY_RIM_COLOUR = "#5b3a24";
export const DIE_COLOURS: Record<Theme, { face: string; ink: string }> = {
  light: { face: "#f5f1e6", ink: "#1f2937" },
  dark: { face: "#27272a", ink: "#f4f4f5" },
};
// req: pack.crest
export const CREST_COLOUR = "#2b2118";
// req: terrain.looks
export const TERRAIN_BASE_COLOURS = {
  forestFloor: "#3f4a2a",
  soil: "#6b4a2e",
  darkEarth: "#4e3d2c",
  moss: "#56703a",
  bank: "#6a5235",
  water: "#3b6e9e",
  packedEarth: "#a08a64",
  marshMud: "#4f5a3a",
  sand: "#c9ad78",
  bareRock: "#7a7268",
} as const;
// req: terrain.looks
export const TERRAIN_STRUCTURE_COLOURS = {
  "fence-post": "#7a5a3a",
  "fence-rails": "#8b6b45",
  hedge: "#3d6b2f",
  "stone-wall": "#8a8178",
  "pipeline-pipes": "#9aa3ab",
  "marsh-pool": "#3b6e9e",
  dune: "#d8c08c",
} as const;
// req: terrain.looks
export const TERRAIN_BLOCK_COLOURS = {
  stone: "#b8ad98",
  steel: "#8d969e",
  "container-red": "#9e3b2b",
  "container-blue": "#2f5a85",
  gravel: "#8c8270",
  "ford-stone": "#a59d8f",
} as const;
// req: light.natural-models
export const NATURE_COLOURS: Readonly<Record<string, string>> = {
  leafsGreen: "#5f8038",
  leafsDark: "#3f6236",
  grass: "#6d8a3f",
  woodBark: "#6e4c33",
  woodBarkDark: "#54392a",
  wood: "#8a6440",
  stone: "#97928a",
  stoneDark: "#77726b",
  dirt: "#7d6248",
};
// req: gallery.open
/** The neutral background behind a gallery thumbnail's piece. */
export const THUMBNAIL_BACKGROUND = "#d9dcd6";
// req: token.pips
export const WOUND_COLOUR = "#b91c1c";
export const WOUND_INK_COLOUR = "#ffffff";
// req: token.discs
export const TOKEN_INK_COLOUR = "#ffffff";
export const TOKEN_BADGE_COLOUR = "#1f2937";
// req: deploy.render
export const DEPLOYMENT_LINE_COLOUR = "#ffffff";
/** Multiplies a texture without changing it. */
export const UNTINTED = "#ffffff";
// req: card.overlay
export const TERRAIN_CARD_COLOURS = {
  border: "#f4f1e8",
  coast: "#5b9bbf",
  wave: "#0369a1",
  stream: "#0284c7",
  marker: "#059669",
  bar: "#065f46",
  number: "#ffffff",
} as const;
