import type { LooseKind, LooseToken } from "@wargaming/core/model/loose-tokens.ts";

export type LooseKindInfo = {
  name: string;
  /** The disc's colour, behind a white glyph on either theme. */
  colour: string;
  /** SVG path data in a 24 × 24 view box, drawn for this repo. */
  glyph: string;
};

// req: loose.kinds
export const LOOSE_CATALOG: Record<LooseKind, LooseKindInfo> = {
  objective: { name: "Objective", colour: "#8d6e00", glyph: "M5 2h2v20H5zM8 3h12l-3 4.5 3 4.5H8z" },
  marker: { name: "Marker", colour: "#1565c0", glyph: "M12 2l8 10-8 10-8-10z" },
  blast: {
    name: "Blast",
    colour: "#d84315",
    glyph:
      "M12 1l1.9 6.4 5.9-3.2-3.2 5.9L23 12l-6.4 1.9 3.2 5.9-5.9-3.2L12 23l-1.9-6.4-5.9 3.2 3.2-5.9L1 12l6.4-1.9-3.2-5.9 5.9 3.2z",
  },
  fire: {
    name: "Fire",
    colour: "#b71c1c",
    glyph: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 2 1 3 2 4 1-3 0-6 1-9z",
  },
  smoke: {
    name: "Smoke",
    colour: "#616161",
    glyph: "M7 19a5 5 0 0 1-.5-10A6 6 0 0 1 18 8a5 5 0 0 1 0 11z",
  },
  spell: {
    name: "Spell",
    colour: "#6a1b9a",
    glyph: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",
  },
  poison: {
    name: "Poison",
    colour: "#2e7d32",
    glyph: "M12 2c0 0 7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z",
  },
  rubble: {
    name: "Rubble",
    colour: "#795548",
    glyph: "M2 20l2-6 5-1 2 7zM12 20l3-9 5 1 2 8zM6 12l2-5 5 1-1 4z",
  },
};

// req: loose.kinds
/** The token's kind name, followed by its number when it has one. */
export function looseTokenName({ kind, number }: Pick<LooseToken, "kind" | "number">): string {
  const { name } = LOOSE_CATALOG[kind];
  return number === undefined ? name : `${name} ${number}`;
}
