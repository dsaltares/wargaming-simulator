import { GAME_CATALOGUE } from "@wargaming/core/model/game-id.ts";
import { CAMP_KIND_IDS } from "@wargaming/core/triumph/camp.ts";
import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import type { z } from "zod";
import type { PackSchema } from "#/logic/packs/pack.ts";
import { TRIUMPH_TERRAIN_KINDS } from "./terrain.ts";

// req: pack.data, pack.terrain
export const TRIUMPH_PACK: z.input<typeof PackSchema> = {
  id: "triumph",
  name: GAME_CATALOGUE.triumph.name,
  units: { name: "MU", mm: 20 },
  formations: false,
  factions: true,
  newGame: { type: "empty", size: "triumph", map: "triumph-zones" },
  sizes: ["triumph"],
  customSize: true,
  mapGroups: ["triumph"],
  dice: ["d6"],
  terrain: [...TRIUMPH_TERRAIN_KINDS],
  // req: pack.tokens
  tokens: ["supported", "screened", "garrisoned", "moved"],
  wounds: false,
  bases: [],
  customBase: false,
  troops: [...TROOP_TYPE_IDS],
  camps: [...CAMP_KIND_IDS],
  // req: player.limits
  players: GAME_CATALOGUE.triumph.players,
};
