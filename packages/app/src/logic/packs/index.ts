import type { GameId } from "@wargaming/core/model/game-id.ts";
import { TRIUMPH_PACK } from "#/logic/triumph/pack.ts";
import { GENERIC_PACK } from "./generic.ts";
import type { Pack } from "./pack.ts";

// req: pack.list
export const PACKS: Readonly<Record<GameId, Pack>> = {
  generic: GENERIC_PACK,
  triumph: TRIUMPH_PACK,
};

// req: pack.list
export const PACK_ORDER: readonly GameId[] = ["generic", "triumph"];
