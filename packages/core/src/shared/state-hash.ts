import { z } from "zod";
import { encodeJson } from "#/codec.ts";
import { type Roll, RollSchema } from "#/model/dice.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { type Player, PlayersSchema } from "#/model/players.ts";

const HASH_DIGITS = 14;

// req: online.hash
export const StateHashSchema = z.string().regex(/^[0-9a-f]{14}$/);

// req: online.hash
export function cyrb53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hash = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return hash.toString(16).padStart(HASH_DIGITS, "0");
}

// req: online.hash
export function hashState(state: GameState): string {
  return cyrb53(encodeJson(GameStateSchema, state));
}

// req: online.hash
export function hashPlayers(players: readonly Player[]): string {
  return cyrb53(encodeJson(PlayersSchema, [...players]));
}

// req: online.reroll
export function hashRolls(rolls: readonly Roll[]): string {
  return cyrb53(encodeJson(z.array(RollSchema), [...rolls]));
}
