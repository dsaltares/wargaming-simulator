import type { TokenKind } from "@wargaming/core/model/tokens.ts";

export type TokenKindInfo = {
  name: string;
  /** The disc's colour, behind a white glyph on either theme. */
  colour: string;
  /** SVG path data in a 24 × 24 view box, drawn for this repo. */
  glyph: string;
};

// req: token.kinds
export const TOKEN_CATALOG: Record<TokenKind, TokenKindInfo> = {
  activated: { name: "Activated", colour: "#2e7d32", glyph: "M13 2L4 14h7l-1 8 9-12h-7z" },
  pinned: {
    name: "Pinned",
    colour: "#c62828",
    glyph: "M12 2a6 6 0 0 1 6 6c0 4-6 14-6 14S6 12 6 8a6 6 0 0 1 6-6z",
  },
  suppressed: {
    name: "Suppressed",
    colour: "#6a1b9a",
    glyph: "M3 5h18v3H3zM3 10.5h18v3H3zM3 16h18v3H3z",
  },
  shaken: { name: "Shaken", colour: "#e65100", glyph: "M10 3h4v11h-4zM10 17h4v4h-4z" },
  disordered: {
    name: "Disordered",
    colour: "#ad1457",
    glyph: "M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z",
  },
  fleeing: { name: "Fleeing", colour: "#5d4037", glyph: "M10 3h4v10h5l-7 8-7-8h5z" },
  charged: {
    name: "Charged",
    colour: "#1565c0",
    glyph: "M12 3l8 8v4l-8-8-8 8v-4zM12 10l8 8v4l-8-8-8 8v-4z",
  },
  engaged: {
    name: "Engaged",
    colour: "#455a64",
    glyph: "M2 5l8 7-8 7zM11 3h2v18h-2zM22 5l-8 7 8 7z",
  },
  overwatch: {
    name: "Overwatch",
    colour: "#00838f",
    glyph: "M11 2h2v7h-2zM11 15h2v7h-2zM2 11h7v2H2zM15 11h7v2h-7zM10 10h4v4h-4z",
  },
  hidden: { name: "Hidden", colour: "#283593", glyph: "M15 2a10 10 0 1 0 7 17A8 8 0 0 1 15 2z" },
  fatigue: { name: "Fatigue", colour: "#827717", glyph: "M6 2h12v4l-4 6 4 6v4H6v-4l4-6-4-6z" },
  objective: {
    name: "Objective",
    colour: "#8d6e00",
    glyph: "M12 2l3 7h7l-5.5 4.5 2 7.5L12 17l-6.5 4 2-7.5L2 9h7z",
  },
  supported: {
    name: "Supported",
    colour: "#558b2f",
    glyph: "M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z",
  },
  screened: {
    name: "Screened",
    colour: "#212121",
    glyph: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z",
  },
  garrisoned: {
    name: "Garrisoned",
    colour: "#9e1f86",
    glyph: "M4 22V4h3v3h3V4h4v3h3V4h3v18h-6v-6h-4v6z",
  },
  moved: { name: "Moved", colour: "#b26a00", glyph: "M3 10h11V5l7 7-7 7v-5H3z" },
};
