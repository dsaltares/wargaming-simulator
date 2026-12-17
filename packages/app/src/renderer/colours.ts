import type { Theme } from "#/logic/theme.ts";

// req: table.render
export const TABLE_EDGE_COLOUR = "#3a2f25";
export const STAND_COLOUR = "#8a8f98";
export const STAND_FRONT_COLOUR = "#c0392b";
// req: select.highlight
export const SELECTION_COLOUR = "#f5b301";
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
