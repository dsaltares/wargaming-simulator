import { DieKindSchema } from "@wargaming/core/model/dice.ts";
import { GAME_CATALOGUE } from "@wargaming/core/model/game-id.ts";
import { TERRAIN_KIND_IDS } from "@wargaming/core/model/terrain-kinds.ts";
import { TOKEN_KINDS } from "@wargaming/core/model/tokens.ts";
import { MAP_GROUPS, SIZE_PRESETS } from "@wargaming/core/table-setup.ts";
import type { z } from "zod";
import type { PackSchema } from "./pack.ts";

// req: pack.data
export const GENERIC_PACK: z.input<typeof PackSchema> = {
  id: "generic",
  name: GAME_CATALOGUE.generic.name,
  units: "choice",
  formations: true,
  factions: false,
  newGame: GAME_CATALOGUE.generic.newGame,
  sizes: SIZE_PRESETS.map(({ id }) => id),
  customSize: true,
  mapGroups: MAP_GROUPS.map(({ id }) => id),
  dice: [...DieKindSchema.options],
  terrain: [...TERRAIN_KIND_IDS],
  // req: pack.tokens
  tokens: TOKEN_KINDS.slice(0, 12),
  wounds: true,
  // req: unit.bases
  bases: [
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
  ],
  customBase: true,
  troops: [],
  camps: [],
  // req: player.limits
  players: GAME_CATALOGUE.generic.players,
};
