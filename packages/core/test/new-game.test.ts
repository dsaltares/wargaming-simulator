import { describe, expect, it } from "vitest";
import { GameStateSchema } from "../src/model/game-state.ts";
import { EntityIdSchema } from "../src/model/ids.ts";
import { createNewGame } from "../src/new-game.ts";

const FIXED_ID = "V1StGXR8_Z5jdHi6B-myT";

describe("createNewGame", () => {
  it("[state.initial#default] has a 1829 × 1219 mm table and one 25 mm stand at the centre facing north", () => {
    const game = createNewGame({ newId: () => FIXED_ID });

    expect(game.table).toEqual({ width: 1829, depth: 1219 });
    expect(game.stands).toEqual([
      {
        id: FIXED_ID,
        base: { shape: "rect", width: 25, depth: 25 },
        position: { x: 0, y: 0 },
        facing: 0,
      },
    ]);
    expect(GameStateSchema.parse(game)).toEqual(game);
  });

  it("[state.ids#format] gives the stand a 21-character URL-safe ID", () => {
    const [stand] = createNewGame().stands;

    expect(stand?.id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(EntityIdSchema.safeParse(stand?.id).success).toBe(true);
  });

  it("[state.ids#unique] gives two new games different stand IDs", () => {
    const first = createNewGame().stands[0]?.id;
    const second = createNewGame().stands[0]?.id;

    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first).not.toBe(second);
  });
});
