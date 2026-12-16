import type { Base } from "@wargaming/core/model/base.ts";

export type BasePreset = {
  /** The Base menu heading the preset sits under. */
  group: "Square" | "Rectangle" | "Round" | "Oval";
  label: string;
  base: Base;
};

// req: unit.bases
/** The Base field's presets, in menu order: the only place their sizes live. */
export const BASE_PRESETS: readonly BasePreset[] = [
  { group: "Square", label: "Square 20 mm", base: { shape: "rect", width: 20, depth: 20 } },
  { group: "Square", label: "Square 25 mm", base: { shape: "rect", width: 25, depth: 25 } },
  { group: "Square", label: "Square 40 mm", base: { shape: "rect", width: 40, depth: 40 } },
  { group: "Square", label: "Square 50 mm", base: { shape: "rect", width: 50, depth: 50 } },
  { group: "Rectangle", label: "Rect 25 × 50 mm", base: { shape: "rect", width: 25, depth: 50 } },
  { group: "Rectangle", label: "Rect 40 × 15 mm", base: { shape: "rect", width: 40, depth: 15 } },
  { group: "Rectangle", label: "Rect 40 × 20 mm", base: { shape: "rect", width: 40, depth: 20 } },
  { group: "Rectangle", label: "Rect 40 × 30 mm", base: { shape: "rect", width: 40, depth: 30 } },
  { group: "Round", label: "Round 25 mm", base: { shape: "round", diameter: 25 } },
  { group: "Round", label: "Round 32 mm", base: { shape: "round", diameter: 32 } },
  { group: "Round", label: "Round 40 mm", base: { shape: "round", diameter: 40 } },
  { group: "Round", label: "Round 50 mm", base: { shape: "round", diameter: 50 } },
  { group: "Round", label: "Round 60 mm", base: { shape: "round", diameter: 60 } },
  { group: "Oval", label: "Oval 60 × 35 mm", base: { shape: "oval", width: 35, depth: 60 } },
  { group: "Oval", label: "Oval 75 × 42 mm", base: { shape: "oval", width: 42, depth: 75 } },
  { group: "Oval", label: "Oval 90 × 52 mm", base: { shape: "oval", width: 52, depth: 90 } },
  { group: "Oval", label: "Oval 105 × 70 mm", base: { shape: "oval", width: 70, depth: 105 } },
];
