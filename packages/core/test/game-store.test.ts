import { describe, expect, it, vi } from "vitest";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { newGame, NEW_GAME_STAND_ID as STAND_ID } from "./fixtures.ts";

function move(x: number, y: number, standId = STAND_ID): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

function newStore() {
  return createGameStore(newGame());
}

describe("createGameStore", () => {
  it("starts with the initial state", () => {
    const initial = newGame();

    expect(createGameStore(initial).getState()).toBe(initial);
  });

  it("replaces the state and notifies subscribers on a successful dispatch", () => {
    const store = newStore();
    const listener = vi.fn(() => {
      expect(store.getState().stands[0]?.position).toEqual({ x: 300, y: -200 });
    });
    store.subscribe(listener);

    const result = store.dispatch(move(300, -200));

    expect(result.ok).toBe(true);
    expect(result.ok && result.state).toBe(store.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("keeps the state and notifies no one when a command fails", () => {
    const store = newStore();
    const before = store.getState();
    const listener = vi.fn();
    store.subscribe(listener);

    const result = store.dispatch(move(10, 10, "AAAAAAAAAAAAAAAAAAAAA"));

    expect(result.ok ? undefined : result.error.code).toBe("stand-not-found");
    expect(store.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribe", () => {
    const store = newStore();
    const kept = vi.fn();
    const removed = vi.fn();
    store.subscribe(kept);
    const unsubscribe = store.subscribe(removed);

    unsubscribe();
    store.dispatch(move(1, 1));

    expect(kept).toHaveBeenCalledTimes(1);
    expect(removed).not.toHaveBeenCalled();
  });

  it("notifies a listener subscribed twice twice, and unsubscribes each separately", () => {
    const store = newStore();
    const listener = vi.fn();
    const first = store.subscribe(listener);
    store.subscribe(listener);

    first();
    store.dispatch(move(1, 1));

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
