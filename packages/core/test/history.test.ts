import { describe, expect, it, vi } from "vitest";
import { encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { isUnsaved } from "#/history.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { NEW_GAME_STAND_ID as A, newGame } from "./fixtures.ts";

const UNKNOWN_STAND = "AAAAAAAAAAAAAAAAAAAAA";

function move(x: number, y: number, standId = A): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

function positionOfA(store: ReturnType<typeof createGameStore>) {
  return store.getState().stands.find(({ id }) => id === A)?.position;
}

function facingOfA(store: ReturnType<typeof createGameStore>) {
  return store.getState().stands.find(({ id }) => id === A)?.facing;
}

/** The game after `history.record#steps`: `A` moved to (100, 0), then to (200, 0). */
function afterSteps() {
  const store = createGameStore(newGame());
  store.dispatch(move(100, 0));
  store.dispatch(move(200, 0));
  return store;
}

/** A new game whose `A` was moved once, then saved. */
function movedAndSaved() {
  const store = createGameStore(newGame());
  store.dispatch(move(100, 0));
  store.markSaved();
  return store;
}

describe("history.record", () => {
  it("[history.record#steps] records two moves as two steps", () => {
    const store = afterSteps();

    expect(store.getHistory().commands).toEqual([move(100, 0), move(200, 0)]);
    expect(store.getHistory().step).toBe(2);
    expect(positionOfA(store)).toEqual({ x: 200, y: 0 });
  });

  it("[history.record#failed] does not record a failed command", () => {
    const store = createGameStore(newGame());

    const result = store.dispatch(move(10, 10, UNKNOWN_STAND));

    expect(result.ok).toBe(false);
    expect(store.getHistory().commands).toEqual([]);
    expect(store.getHistory().step).toBe(0);
  });

  it("[history.record#unlimited] keeps 1,000 steps and undoes them all", () => {
    const store = createGameStore(newGame());

    for (let k = 1; k <= 1000; k++) {
      expect(store.dispatch({ type: "stand.rotate", args: { standId: A, facing: k } }).ok).toBe(
        true,
      );
    }

    expect(store.getHistory().commands).toHaveLength(1000);
    expect(store.getHistory().step).toBe(1000);
    for (let k = 0; k < 1000; k++) {
      store.undo();
    }
    expect(facingOfA(store)).toBe(0);
    expect(store.getHistory().step).toBe(0);
  });
});

describe("history.undo", () => {
  it("[history.undo#one] steps back to the state before the last move", () => {
    const store = createGameStore(newGame());
    store.dispatch(move(100, 0));
    const shownBefore = store.getState();
    store.dispatch(move(200, 0));

    expect(store.undo()).toBe(true);

    expect(positionOfA(store)).toEqual({ x: 100, y: 0 });
    expect(store.getState()).toBe(shownBefore);
    expect(store.getHistory().step).toBe(1);
    expect(store.getHistory().commands).toEqual([move(100, 0), move(200, 0)]);
  });

  it("[history.undo#to-start] undoes back to the starting state", () => {
    const initial = newGame();
    const store = createGameStore(initial);
    store.dispatch(move(100, 0));
    store.dispatch(move(200, 0));

    store.undo();
    store.undo();

    expect(store.getHistory().step).toBe(0);
    expect(encodeJson(GameStateSchema, store.getState())).toBe(
      encodeJson(GameStateSchema, initial),
    );
  });

  it("[history.undo#at-start] does nothing at step 0", () => {
    const store = createGameStore(newGame());
    const state = store.getState();
    const history = store.getHistory();
    const listener = vi.fn();
    store.subscribe(listener);

    expect(store.undo()).toBe(false);

    expect(store.getState()).toBe(state);
    expect(store.getHistory()).toBe(history);
    expect(listener).not.toHaveBeenCalled();
  });

  it("notifies subscribers when it steps back", () => {
    const store = afterSteps();
    const listener = vi.fn();
    store.subscribe(listener);

    store.undo();

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("history.redo", () => {
  it("[history.redo#forward] redoes both moves with the states shown before", () => {
    const store = createGameStore(newGame());
    store.dispatch(move(100, 0));
    const first = store.getState();
    store.dispatch(move(200, 0));
    const second = store.getState();
    store.undo();
    store.undo();

    expect(store.redo()).toBe(true);
    expect(positionOfA(store)).toEqual({ x: 100, y: 0 });
    expect(store.getHistory().step).toBe(1);
    expect(store.getState()).toBe(first);

    expect(store.redo()).toBe(true);
    expect(positionOfA(store)).toEqual({ x: 200, y: 0 });
    expect(store.getHistory().step).toBe(2);
    expect(store.getState()).toBe(second);
  });

  it("[history.redo#at-end] does nothing at the last step", () => {
    const store = afterSteps();
    const state = store.getState();
    const history = store.getHistory();
    const listener = vi.fn();
    store.subscribe(listener);

    expect(store.redo()).toBe(false);

    expect(store.getState()).toBe(state);
    expect(store.getHistory()).toBe(history);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("history.branch", () => {
  it("[history.branch#drop] drops the redo steps when a command follows an undo", () => {
    const store = afterSteps();
    store.undo();

    store.dispatch(move(0, 300));

    expect(store.getHistory().commands).toEqual([move(100, 0), move(0, 300)]);
    expect(store.getHistory().step).toBe(2);
    expect(store.redo()).toBe(false);
    expect(positionOfA(store)).toEqual({ x: 0, y: 300 });
  });

  it("[history.branch#failed-keeps] keeps the redo steps when the command fails", () => {
    const store = afterSteps();
    store.undo();

    expect(store.dispatch(move(10, 10, UNKNOWN_STAND)).ok).toBe(false);

    expect(store.getHistory().commands).toEqual([move(100, 0), move(200, 0)]);
    expect(store.getHistory().step).toBe(1);
    store.redo();
    expect(positionOfA(store)).toEqual({ x: 200, y: 0 });
  });
});

describe("file.unsaved", () => {
  it("starts a new game saved at step 0", () => {
    const store = createGameStore(newGame());

    expect(store.getHistory().saved).toBe(0);
    expect(isUnsaved(store.getHistory())).toBe(false);
  });

  it("[file.unsaved#undo-back] is unsaved after an undo and saved again after the redo", () => {
    const store = movedAndSaved();

    store.undo();
    expect(isUnsaved(store.getHistory())).toBe(true);

    store.redo();
    expect(isUnsaved(store.getHistory())).toBe(false);
  });

  it("[file.unsaved#branch] is unsaved after a new command replaces the saved step", () => {
    const store = movedAndSaved();
    store.undo();

    store.dispatch(move(0, 300));

    expect(store.getHistory().step).toBe(1);
    expect(store.getHistory().saved).toBeNull();
    expect(isUnsaved(store.getHistory())).toBe(true);
  });

  it("keeps the saved step when a command follows it", () => {
    const store = movedAndSaved();

    store.dispatch(move(200, 0));

    expect(store.getHistory().saved).toBe(1);
    expect(isUnsaved(store.getHistory())).toBe(true);
  });

  it("notifies subscribers when the game is marked saved", () => {
    const store = createGameStore(newGame());
    const listener = vi.fn();
    store.subscribe(listener);

    store.markSaved();

    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("load", () => {
  it("replaces the game with a replayed history at its step and notifies", () => {
    const source = afterSteps();
    source.undo();
    const states = [source.getHistory().initial];
    const replay = createGameStore(source.getHistory().initial);
    for (const command of source.getHistory().commands) {
      replay.dispatch(command);
      states.push(replay.getState());
    }
    const store = createGameStore(newGame());
    const listener = vi.fn();
    store.subscribe(listener);

    store.load({ history: source.getHistory(), states });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getHistory()).toBe(source.getHistory());
    expect(store.getState()).toBe(states[1]);
    store.redo();
    expect(store.getState()).toBe(states[2]);
  });
});
