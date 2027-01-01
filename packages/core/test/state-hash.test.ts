import { describe, expect, it } from "vitest";
import type { GameState } from "#/model/game-state.ts";
import { cyrb53, hashPlayers, hashState } from "#/shared/state-hash.ts";
import { newGame } from "./fixtures.ts";

function movedOneMm(state: GameState): GameState {
  return {
    ...state,
    stands: state.stands.map((stand) => ({ ...stand, position: { x: 1, y: 0 } })),
  };
}

describe("state hash", () => {
  it("[online.hash#equal] pins the hash of state.model#example, and a stand 1 mm further changes it", () => {
    expect(hashState(newGame())).toBe("1d32dcee392216");
    expect(hashState(newGame())).toBe(hashState(newGame()));
    expect(hashState(movedOneMm(newGame()))).toBe("0b055aba89121f");
  });

  it("[online.hash#equal] is cyrb53 as 14 hexadecimal digits, zeros first", () => {
    expect(Number.parseInt(cyrb53("a"), 16)).toBe(7929297801672961);
    expect(Number.parseInt(cyrb53("b"), 16)).toBe(8684336938537663);
    expect(cyrb53("")).toBe("0bdcb81aee8d83");
    expect(cyrb53("Ærø · 戦 🎲")).toBe("1738c03b83ca9e");
    for (const text of ["", "a", "Ærø · 戦 🎲", "x".repeat(1000)]) {
      expect(cyrb53(text)).toMatch(/^[0-9a-f]{14}$/);
    }
  });

  it("[online.hash#equal] hashes a list of players, in order", () => {
    const ana = { seat: 1, name: "Ana", colour: "red" } as const;
    const bo = { seat: 2, name: "Bo", colour: "blue" } as const;
    expect(hashPlayers([ana])).toBe("1b24341939fe11");
    expect(hashPlayers([ana, bo])).not.toBe(hashPlayers([bo, ana]));
  });
});
