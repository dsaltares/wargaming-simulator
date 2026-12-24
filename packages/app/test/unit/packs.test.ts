import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { TOKEN_KINDS } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PACK_ORDER, PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { PackSchema } from "#/logic/packs/pack.ts";

function counter() {
  let next = 0;
  return () => `id${String(next++).padStart(19, "0")}`;
}

describe("packs", () => {
  it("[pack.list#order] lists Generic then Triumph!", () => {
    expect(PACK_ORDER.map((id) => [PACKS[id].id, PACKS[id].name])).toEqual([
      ["generic", "Generic"],
      ["triumph", "Triumph!"],
    ]);
  });

  it.each(PACK_ORDER)("[pack.data#valid] round-trips the %s pack through the codec", (id) => {
    const decoded = decodeJson(PackSchema, encodeJson(PackSchema, PACKS[id]));
    expect(decoded).toEqual({ ok: true, value: PACKS[id] });
  });

  it.each([
    ["an unknown terrain kind", "terrain.0", { terrain: ["volcano", "wood"] }],
    ["an added field", "rules", { rules: 1 }],
  ])("[pack.data#invalid] refuses %s at its path", (_, path, change) => {
    const text = encodeJson(z.unknown(), { ...PACKS.triumph, ...change });
    const decoded = decodeJson(PackSchema, text);
    expect(decoded.ok).toBe(false);
    expect(decoded.ok ? undefined : decoded.error).toMatchObject({ code: "invalid-shape", path });
  });

  it("[pack.data#unknown-troop] refuses an unknown troop type at its path", () => {
    const troops = ["ninjas", ...PACKS.triumph.troops.slice(1)];
    const text = encodeJson(z.unknown(), { ...PACKS.triumph, troops });
    const decoded = decodeJson(PackSchema, text);
    expect(decoded.ok ? undefined : decoded.error).toMatchObject({
      code: "invalid-shape",
      path: "troops.0",
    });
  });

  it("[pack.data#unknown-camp] refuses an unknown camp at its path", () => {
    const camps = ["castle", ...PACKS.triumph.camps.slice(1)];
    const text = encodeJson(z.unknown(), { ...PACKS.triumph, camps });
    const decoded = decodeJson(PackSchema, text);
    expect(decoded.ok ? undefined : decoded.error).toMatchObject({
      code: "invalid-shape",
      path: "camps.0",
    });
  });

  it("[pack.data#players] allows Generic 1 to 8 players without factions, and Triumph! 2 to 2 with them", () => {
    expect([PACKS.generic.players, PACKS.generic.factions]).toEqual([{ min: 1, max: 8 }, false]);
    expect([PACKS.triumph.players, PACKS.triumph.factions]).toEqual([{ min: 2, max: 2 }, true]);
  });

  it.each([
    ["more fewest than most players", { min: 3, max: 2 }, "players.min"],
    ["nine players", { min: 1, max: 9 }, "players.max"],
  ])("[pack.data#players] refuses %s at its path", (_, players, path) => {
    const text = encodeJson(z.unknown(), { ...PACKS.generic, players });
    const decoded = decodeJson(PackSchema, text);
    expect(decoded.ok ? undefined : decoded.error).toMatchObject({ code: "invalid-shape", path });
  });

  it("[pack.tokens#panels] offers Generic the first twelve kinds and Wounds, Triumph! the last four and none", () => {
    expect([PACKS.generic.tokens, PACKS.generic.wounds]).toEqual([TOKEN_KINDS.slice(0, 12), true]);
    expect([PACKS.triumph.tokens, PACKS.triumph.wounds]).toEqual([
      ["supported", "screened", "garrisoned", "moved"],
      false,
    ]);
  });

  it("[pack.data#invalid] refuses an unknown token kind at its path", () => {
    const text = encodeJson(z.unknown(), { ...PACKS.triumph, tokens: ["banner"] });
    const decoded = decodeJson(PackSchema, text);
    expect(decoded.ok ? undefined : decoded.error).toMatchObject({
      code: "invalid-shape",
      path: "tokens.0",
    });
  });

  it("[pack.data#valid] gives the Generic pack every size, map group, die and terrain kind", () => {
    expect(PACKS.generic.sizes).toHaveLength(7);
    expect(PACKS.generic.mapGroups).toEqual(["the-old-world", "battle-march", "triumph", "grids"]);
    expect(PACKS.generic.dice).toEqual(["d6", "d3", "artillery", "scatter"]);
    expect(PACKS.generic.bases.map(({ label }) => label)).toContain("Square 25 mm");
  });
});

describe("newGameFor", () => {
  it("[pack.new-game#state] starts an empty 960 × 640 mm Triumph! game with its deployment", () => {
    const state = newGameFor(PACKS.triumph, counter());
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
    const state = newGameFor(PACKS.triumph, counter());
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
    expect(newGameFor(PACKS.generic, counter())).toEqual(createNewGame({ newId: counter() }));
  });
});
