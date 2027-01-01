import { RateLimiterMemory } from "rate-limiter-flexible";
import { consume } from "#/auth/limits.ts";
import type { PasswordGuesses } from "./admission.ts";

// req: lobby.guesses
const GUESS_LIMIT = { points: 5, duration: 15 * 60 };

// req: lobby.guesses
/** 5 guesses in 15 minutes for each player at each game; on in production only, as the accounts' limits are. */
export function createPasswordGuesses(enabled: boolean): PasswordGuesses {
  if (!enabled) {
    return { take: async () => true, giveBack: async () => {} };
  }
  const limiter = new RateLimiterMemory(GUESS_LIMIT);
  const keyOf = (userId: string, gameId: string) => `${userId} ${gameId}`;
  return {
    take: (userId, gameId) => consume(limiter, keyOf(userId, gameId)),
    giveBack: async (userId, gameId) => {
      await limiter.reward(keyOf(userId, gameId));
    },
  };
}
