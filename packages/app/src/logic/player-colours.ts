import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type PlayerColour, playerOfUnit } from "@wargaming/core/model/players.ts";
import { SIDE_COLOURS } from "./side-colours.ts";

export type PlayerColourLook = { name: string; value: string };

// req: player.colours
// Red and blue are the deployment zones' colours, so the default players match zones A and B.
export const PLAYER_COLOUR_CATALOG: Record<PlayerColour, PlayerColourLook> = {
  red: { name: "Red", value: SIDE_COLOURS.a },
  blue: { name: "Blue", value: SIDE_COLOURS.b },
  green: { name: "Green", value: "#2f8f4e" },
  purple: { name: "Purple", value: "#8a4fbf" },
  orange: { name: "Orange", value: "#c8641a" },
  pink: { name: "Pink", value: "#cf4f92" },
  brown: { name: "Brown", value: "#7d5a3c" },
  grey: { name: "Grey", value: "#6f757e" },
};

// req: player.base-colour
/** The colour of the player whose unit holds the stand; undefined for a stand in no unit. */
export function standPlayerColour(state: GameState, standId: EntityId): string | undefined {
  const unit = state.units.find(({ standIds }) => standIds.includes(standId));
  const player = unit === undefined ? undefined : playerOfUnit(state, unit);
  return player === undefined ? undefined : PLAYER_COLOUR_CATALOG[player.colour].value;
}
