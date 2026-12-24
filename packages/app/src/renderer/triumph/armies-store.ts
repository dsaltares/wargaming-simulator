import type { GameStore } from "@wargaming/core/game-store.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { useStore } from "zustand/react";
import { reserveRowCounts } from "#/logic/triumph/army-panel.ts";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";

/** The "Armies" panel's view state: page-lived, never persisted, never in the game. */
export type ArmiesView = {
  open: boolean;
  /** The player whose part the panel scrolls to next; null once it has. */
  scrollTo: Seat | null;
  /** The number of stands chosen in each row of a reserve, by the row's key; never 0. */
  chosen: Readonly<Record<EntityId, number>>;
};

export type ArmiesStore = ReadableStore<ArmiesView> & {
  toggle(): void;
  /** Opens the panel, if it is closed, and scrolls it to the player's part when one is given. */
  show(seat?: Seat): void;
  /** The panel has scrolled to `scrollTo`. */
  scrolled(): void;
  /** Sets the number of stands chosen in the row with this key. */
  choose(rowKey: EntityId, count: number): void;
  /** Chooses no stand in the rows with these keys. */
  unchoose(rowKeys: readonly EntityId[]): void;
  /** Cuts each number to its row's in `counts`, dropping those of rows that aren't there. */
  cut(counts: ReadonlyMap<EntityId, number>): void;
};

type Chosen = ArmiesView["chosen"];

// req: army.choose
function withoutKeys(chosen: Chosen, keys: readonly EntityId[]): Chosen {
  return Object.fromEntries(Object.entries(chosen).filter(([key]) => !keys.includes(key)));
}

// req: army.choose
/** The numbers cut to what the rows have, and those of rows that are gone dropped; null if none changes. */
function cutChosen(chosen: Chosen, counts: ReadonlyMap<EntityId, number>): Chosen | null {
  const entries = Object.entries(chosen);
  const cut = entries.flatMap(([key, count]): [EntityId, number][] => {
    const kept = Math.min(count, counts.get(key) ?? 0);
    return kept > 0 ? [[key, kept]] : [];
  });
  const same = cut.length === entries.length && cut.every(([key, count]) => chosen[key] === count);
  return same ? null : Object.fromEntries(cut);
}

// req: army.panel, army.card, army.choose
export function createArmiesStore(): ArmiesStore {
  const { read, set } = createViewStore<ArmiesView>({ open: false, scrollTo: null, chosen: {} });
  const chosen = () => read.getState().chosen;
  return {
    ...read,
    toggle: () => set({ open: !read.getState().open, scrollTo: null }),
    show: (seat) => set({ open: true, scrollTo: seat ?? null }),
    scrolled: () => set({ scrollTo: null }),
    choose: (rowKey, count) =>
      set({
        chosen: count > 0 ? { ...chosen(), [rowKey]: count } : withoutKeys(chosen(), [rowKey]),
      }),
    unchoose: (rowKeys) => set({ chosen: withoutKeys(chosen(), rowKeys) }),
    cut: (counts) => {
      const cut = cutChosen(chosen(), counts);
      if (cut !== null) {
        set({ chosen: cut });
      }
    },
  };
}

// req: army.panel, army.choose
/**
 * Closes the panel whenever the game shown isn't Triumph!, and cuts the numbers chosen to what
 * the rows have, so that a row that goes and comes back, as with undo and redo, has none chosen.
 */
export function followGame(armies: ArmiesStore, store: GameStore): () => void {
  const follow = () => {
    const game = store.getState();
    if (armies.getState().open && gameOf(game) !== "triumph") {
      armies.toggle();
    }
    armies.cut(reserveRowCounts(game));
  };
  follow();
  return store.subscribe(follow);
}

// req: army.panel
export function useArmiesOpen(armies: ArmiesStore): boolean {
  return useStore(armies, ({ open }) => open);
}

// req: army.choose
export function useChosen(armies: ArmiesStore): ArmiesView["chosen"] {
  return useStore(armies, ({ chosen }) => chosen);
}

// req: army.card
export function useScrollTo(armies: ArmiesStore): Seat | null {
  return useStore(armies, ({ scrollTo }) => scrollTo);
}
