import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import {
  type DragEvent,
  type DragState,
  drawnPosition,
  IDLE_DRAG,
  reduceDrag,
} from "../../src/logic/drag.ts";

const STAND_ID = "stand-1";

function newGame(): GameState {
  return createNewGame({ newId: () => STAND_ID });
}

/** Feeds the events through reduceDrag, collecting every command it emits. */
function run(game: GameState, ...events: DragEvent[]): { state: DragState; commands: Command[] } {
  let state: DragState = IDLE_DRAG;
  const commands: Command[] = [];
  for (const event of events) {
    const result = reduceDrag(state, event, game);
    state = result.state;
    if (result.command !== undefined) {
      commands.push(result.command);
    }
  }
  return { state, commands };
}

function press(x: number, y: number): DragEvent {
  return { type: "press", standId: STAND_ID, point: { x, y } };
}

function move(x: number, y: number): DragEvent {
  return { type: "move", point: { x, y } };
}

/** The game's only stand. */
function theStand(game: GameState): Stand {
  const stand = game.stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand;
}

const RELEASE: DragEvent = { type: "release" };

/** The stand's position after applying the commands to the game. */
function positionAfter(game: GameState, commands: Command[]): { x: number; y: number } {
  const state = commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, game);
  return theStand(state).position;
}

describe("drag", () => {
  it("[drag.move#offset] keeps the grabbed point under the pointer", () => {
    const game = newGame();
    const dragged = run(game, press(10, 10), move(200, 100));
    const { state, commands } = run(game, press(10, 10), move(200, 100), RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 190, y: 90 });
    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([
      { type: "stand.move", args: { standId: STAND_ID, to: { x: 190, y: 90 } } },
    ]);
    expect(positionAfter(game, commands)).toEqual({ x: 190, y: 90 });
  });

  it("[drag.move#offset] rounds the released position to whole mm", () => {
    const game = newGame();
    const { commands } = run(game, press(0.4, -0.2), move(100.3, 49.9), RELEASE);

    expect(commands).toEqual([
      { type: "stand.move", args: { standId: STAND_ID, to: { x: 100, y: 50 } } },
    ]);
  });

  it("[drag.clamp#east] stops the preview at the east edge, as the command does", () => {
    const game = newGame();
    const dragged = run(game, press(0, 0), move(950, 0));
    const { commands } = run(game, press(0, 0), move(950, 0), RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 902, y: 0 });
    expect(positionAfter(game, commands)).toEqual({ x: 902, y: 0 });
  });

  it("[drag.clamp#east] previews exactly what the command produces", () => {
    const game = newGame();
    const points = [
      { x: 950, y: 0 },
      { x: -2000, y: 700.5 },
      { x: 0.5, y: -0.5 },
      { x: -914.5, y: -609.5 },
      { x: 123.49, y: -456.51 },
    ];
    for (const point of points) {
      const dragged = run(game, press(3, -2), move(point.x, point.y));
      const { commands } = run(game, press(3, -2), move(point.x, point.y), RELEASE);
      const preview = drawnPosition(dragged.state, theStand(game));

      expect(commands.length > 0 ? positionAfter(game, commands) : { x: 0, y: 0 }).toEqual(preview);
    }
  });

  it("[drag.cancel#escape] restores the start and applies no command", () => {
    const game = newGame();
    const dragged = run(game, press(0, 0), move(150, 50));
    const cancelled = run(game, press(0, 0), move(150, 50), { type: "cancel" });
    const released = run(game, press(0, 0), move(150, 50), { type: "cancel" }, RELEASE);

    expect(drawnPosition(dragged.state, theStand(game))).toEqual({ x: 150, y: 50 });
    expect(drawnPosition(cancelled.state, theStand(game))).toEqual({ x: 0, y: 0 });
    expect(released.state).toEqual(IDLE_DRAG);
    expect(released.commands).toEqual([]);
  });

  it("[drag.cancel#escape] ignores moves after the cancel", () => {
    const game = newGame();
    const { state, commands } = run(
      game,
      press(0, 0),
      move(150, 50),
      { type: "cancel" },
      move(300, 0),
      RELEASE,
    );

    expect(drawnPosition(state, theStand(game))).toEqual({ x: 0, y: 0 });
    expect(commands).toEqual([]);
  });

  it("[drag.cancel#click] applies no command for a press and release without moving", () => {
    const game = newGame();
    const { state, commands } = run(game, press(5, 5), RELEASE);

    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([]);
  });

  it("[drag.cancel#click] applies no command when the stand ends where it started", () => {
    const game = newGame();
    const { commands } = run(game, press(5, 5), move(100, 100), move(5.2, 4.9), RELEASE);

    expect(commands).toEqual([]);
  });

  it("[drag.move#offset] ignores a press on a stand that does not exist", () => {
    const game = newGame();
    const { state, commands } = run(
      game,
      { type: "press", standId: "missing", point: { x: 0, y: 0 } },
      move(100, 0),
      RELEASE,
    );

    expect(state).toEqual(IDLE_DRAG);
    expect(commands).toEqual([]);
  });

  it("[drag.move#offset] ends the drag if the stand leaves the game", () => {
    const game = newGame();
    const dragging = run(game, press(0, 0)).state;
    const empty = { ...game, stands: [] };
    const moved = reduceDrag(dragging, move(100, 0), empty);

    expect(moved).toEqual({ state: IDLE_DRAG });
  });
});
