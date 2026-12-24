import type { Player } from "@wargaming/core/model/players.ts";
import { describe, expect, it } from "vitest";
import { edgeLabel, sideNames, sidePlayers } from "#/logic/triumph/battle-edges.ts";

const ann: Player = { seat: 2, name: "Ann", colour: "blue" };
const bo: Player = { seat: 1, name: "Bo", colour: "red" };

describe("each player's table edge", () => {
  it("[battle.edges#order] the first player in the list is far and the second near, whatever their seats", () => {
    expect(sidePlayers([ann, bo])).toEqual({ a: ann, b: bo });
    const names = sideNames([ann, bo]) ?? expect.unreachable();
    expect([edgeLabel(names, "a"), edgeLabel(names, "b")]).toEqual([
      "Ann (far edge)",
      "Bo (near edge)",
    ]);
  });

  it("[battle.edges#order] a game with one player has no sides", () => {
    expect(sidePlayers([ann])).toBeNull();
    expect(sideNames([ann])).toBeNull();
  });
});
