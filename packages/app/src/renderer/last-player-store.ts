import type { Seat } from "@wargaming/core/model/seat.ts";

/** The seat chosen when "Add" was last clicked in "Add unit": view state, none in a new game. */
export type LastPlayerStore = {
  getSeat(): Seat | null;
  setSeat(seat: Seat): void;
  clear(): void;
};

// req: player.add-field
export function createLastPlayerStore(): LastPlayerStore {
  let last: Seat | null = null;
  return {
    getSeat: () => last,
    setSeat(seat) {
      last = seat;
    },
    clear() {
      last = null;
    },
  };
}
