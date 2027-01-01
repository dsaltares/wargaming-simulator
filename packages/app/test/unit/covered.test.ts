import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { withLooseTokens } from "@wargaming/core/model/loose-tokens.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { previewedCovered, previewedGame, sameIds } from "#/logic/covered.ts";
import { type DragState, IDLE_DRAG, reduceDrag } from "#/logic/drag.ts";
import { NOTHING_SELECTED } from "#/logic/selection.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "CoverAXXXXXXXXXXXXXXX";
const B = "CoverBXXXXXXXXXXXXXXX";
const C = "CoverCXXXXXXXXXXXXXXX";
const X = "CoverXXXXXXXXXXXXXXXX";

/** The game of `loose.cover#blast`. */
const coverGame = () =>
  withLooseTokens(
    tableWith(
      standAt(A, SQUARE_25, 30, 0),
      standAt(B, SQUARE_25, 0, 32.5),
      standAt(C, SQUARE_25, -31, -31),
    ),
    [{ id: X, kind: "blast", position: { x: 0, y: 0 } }],
  );

/** A drag of stand `C` pressed at its centre and moved to `to`. */
function draggingC(to: { x: number; y: number }): DragState {
  const game = coverGame();
  const pressed = reduceDrag(
    IDLE_DRAG,
    { type: "press", standId: C, point: { x: -31, y: -31 }, shift: false, alt: false },
    game,
    NOTHING_SELECTED,
  ).state;
  return reduceDrag(pressed, { type: "move", point: to, shift: false, snap: false }, game, {
    kind: "units",
    ids: [],
  }).state;
}

describe("covered stands in the previewed game", () => {
  it("[loose.cover-outline#show] at rest it is the game's coverage, and the game itself", () => {
    const game = coverGame();
    expect(previewedGame(game, IDLE_DRAG, [])).toBe(game);
    expect([...previewedCovered(game, IDLE_DRAG, [])]).toEqual([A]);

    const moved = applyCommand(game, {
      type: "loose.move",
      args: { tokenIds: [X], by: { x: 0, y: 50 } },
    });
    expect(moved.ok && [...previewedCovered(moved.state, IDLE_DRAG, [])]).toEqual([B]);
  });

  it("[loose.cover-outline#drag] a previewed token covers where it is drawn", () => {
    const moved = { id: X, kind: "blast", position: { x: 0, y: 50 } } as const;
    expect([...previewedCovered(coverGame(), IDLE_DRAG, [moved])]).toEqual([B]);
  });

  it("[loose.cover-outline#drag] a previewed stand is covered where it is drawn", () => {
    const covered = previewedCovered(coverGame(), draggingC({ x: -10, y: -10 }), []);
    expect([...covered].sort()).toEqual([A, C].sort());
  });

  it("keeps a game without loose tokens without the field", () => {
    const game = tableWith(standAt(A, SQUARE_25, 30, 0));
    const previewed = previewedGame(game, draggingC({ x: 0, y: 0 }), []);
    expect(previewed).not.toHaveProperty("looseTokens");
    expect(previewedCovered(game, IDLE_DRAG, []).size).toBe(0);
  });

  it("compares covered sets by their IDs", () => {
    expect(sameIds(new Set([A, B]), new Set([B, A]))).toBe(true);
    expect(sameIds(new Set([A]), new Set([B]))).toBe(false);
    expect(sameIds(new Set([A]), new Set([A, B]))).toBe(false);
  });
});
