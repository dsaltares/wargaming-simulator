import { PLAYER_COLOURS } from "@wargaming/core/model/players.ts";
import { describe, expect, it } from "vitest";
import { PLAYER_COLOUR_CATALOG } from "#/logic/player-colours.ts";
import { STAND_FRONT_COLOUR } from "#/renderer/colours.ts";

function channel(hex: string, at: number): number {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG's relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG's contrast ratio of two colours. */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe("player colours", () => {
  it("[player.colours#list] eight colours in order, each contrasting with the front marker", () => {
    const listed = PLAYER_COLOURS.map((id) => ({ id, ...PLAYER_COLOUR_CATALOG[id] }));

    expect(listed).toEqual([
      { id: "red", name: "Red", value: "#d64545" },
      { id: "blue", name: "Blue", value: "#3d6fd6" },
      { id: "green", name: "Green", value: "#2f8f4e" },
      { id: "purple", name: "Purple", value: "#8a4fbf" },
      { id: "orange", name: "Orange", value: "#c8641a" },
      { id: "pink", name: "Pink", value: "#cf4f92" },
      { id: "brown", name: "Brown", value: "#7d5a3c" },
      { id: "grey", name: "Grey", value: "#6f757e" },
    ]);
    expect(Object.keys(PLAYER_COLOUR_CATALOG)).toEqual([...PLAYER_COLOURS]);
    for (const { value } of listed) {
      expect(contrast(value, STAND_FRONT_COLOUR)).toBeGreaterThanOrEqual(3);
    }
  });
});
