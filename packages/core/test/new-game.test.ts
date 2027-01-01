import { describe, expect, it } from "vitest";
import { GameStateSchema } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { createNewGame, newGameFor } from "#/new-game.ts";
import { idsFrom } from "./fixtures.ts";

const FIXED_ID = "V1StGXR8_Z5jdHi6B-myT";
const UNIT_ID = "U1nitXq8_Pw3rTz-k7Ld5";

describe("createNewGame", () => {
  it("[state.initial#default] has a 1829 × 1219 mm table and one 25 mm stand at the centre facing north", () => {
    const game = createNewGame({ newId: idsFrom(FIXED_ID, UNIT_ID) });

    expect(game.table).toEqual({ width: 1829, depth: 1219, mat: "grass" });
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

  it('[state.initial#unit] puts the stand alone in the skirmish unit "Unit 1"', () => {
    const game = createNewGame();
    const [stand] = game.stands;

    expect(game.units).toEqual([
      {
        id: expect.stringMatching(/^[A-Za-z0-9_-]{21}$/),
        name: "Unit 1",
        formation: { type: "skirmish", chain: 25, spread: 229 },
        standIds: [stand?.id],
      },
    ]);
    expect(game.units[0]?.id).not.toBe(stand?.id);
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

function counter() {
  let next = 0;
  return () => `id${String(next++).padStart(19, "0")}`;
}

describe("newGameFor", () => {
  it("[pack.new-game#state] starts an empty 960 × 640 mm Triumph! game with its deployment", () => {
    const state = newGameFor("triumph", counter());
    expect(state.table).toEqual({ width: 960, depth: 640, mat: "grass" });
    expect([state.terrain, state.stands, state.units, state.rolls]).toEqual([[], [], [], []]);
    expect(state.game).toBe("triumph");
    expect(state.deployment?.zones.map(({ name, side, outline }) => [name, side, outline])).toEqual(
      [
        [
          "Deployment Zone A",
          "a",
          [
            { x: -480, y: 160 },
            { x: 480, y: 160 },
            { x: 480, y: 320 },
            { x: -480, y: 320 },
          ],
        ],
        [
          "Deployment Zone B",
          "b",
          [
            { x: -480, y: -320 },
            { x: 480, y: -320 },
            { x: 480, y: -160 },
            { x: -480, y: -160 },
          ],
        ],
      ],
    );
    expect(state.deployment?.lines.map(({ from, to }) => [from, to])).toEqual([
      [
        { x: -160, y: -320 },
        { x: -160, y: 320 },
      ],
      [
        { x: 160, y: -320 },
        { x: 160, y: 320 },
      ],
      [
        { x: -480, y: 0 },
        { x: 480, y: 0 },
      ],
    ]);
  });

  it("[pack.new-game#state] gives the deployment five new, distinct IDs", () => {
    const state = newGameFor("triumph", counter());
    const ids = [...(state.deployment?.zones ?? []), ...(state.deployment?.lines ?? [])].map(
      ({ id }) => id,
    );
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9_-]{21}$/);
    }
  });

  it("[pack.new-game#state] starts today's new game for the Generic pack", () => {
    expect(newGameFor("generic", counter())).toEqual(createNewGame({ newId: counter() }));
  });
});
