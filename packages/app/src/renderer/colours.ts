import type { Theme } from "#/logic/theme.ts";

// req: table.render
export const TABLE_COLOUR = "#4a7a46";
export const STAND_COLOUR = "#8a8f98";
export const STAND_FRONT_COLOUR = "#c0392b";
// req: select.highlight
export const SELECTION_COLOUR = "#f5b301";
// req: measure.ruler
export const MEASURE_COLOUR: Record<Theme, string> = { light: "#0891b2", dark: "#22d3ee" };
// req: unit.coherency-warning
export const WARNING_COLOUR: Record<Theme, string> = { light: "#dc2626", dark: "#f87171" };
