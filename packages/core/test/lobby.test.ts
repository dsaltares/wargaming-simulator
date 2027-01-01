import { describe, expect, it } from "vitest";
import { GAME_CATALOGUE } from "#/model/game-id.ts";
import {
  CreateGameInputSchema,
  GAME_NAME_MESSAGE,
  GAME_PASSWORD_MESSAGE,
  gameName,
  onlineSeats,
} from "#/model/lobby.ts";

function messagesOf(input: unknown): string[] {
  const result = CreateGameInputSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map(({ message }) => message);
}

describe("the games' catalogue", () => {
  it("names each game and gives its player limits and new game", () => {
    expect(GAME_CATALOGUE).toEqual({
      generic: { name: "Generic", players: { min: 1, max: 8 }, newGame: { type: "sandbox" } },
      triumph: {
        name: "Triumph!",
        players: { min: 2, max: 2 },
        newGame: { type: "empty", size: "triumph", map: "triumph-zones" },
      },
    });
  });
});

describe("creating an online game", () => {
  it("offers 2 to 8 seats for Generic, whatever its pack's minimum, and 2 for Triumph!", () => {
    expect(onlineSeats("generic")).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(onlineSeats("triumph")).toEqual([2]);
  });

  it.each([
    ["generic", 1],
    ["generic", 9],
    ["triumph", 3],
    ["generic", 2.5],
  ])("refuses a %s game for %s players", (game, seats) => {
    expect(CreateGameInputSchema.safeParse({ game, seats }).success).toBe(false);
  });

  it("trims the name and keeps the password exactly as typed", () => {
    expect(
      CreateGameInputSchema.parse({
        game: "triumph",
        name: "  Duel ",
        seats: 2,
        password: " pw 1 ",
      }),
    ).toEqual({ game: "triumph", name: "Duel", seats: 2, password: " pw 1 " });
  });

  it("refuses a name of 41 characters, and a password of 3 or 65", () => {
    expect(messagesOf({ game: "generic", seats: 2, name: "x".repeat(41) })).toEqual([
      GAME_NAME_MESSAGE,
    ]);
    expect(messagesOf({ game: "generic", seats: 2, password: "abc" })).toEqual([
      GAME_PASSWORD_MESSAGE,
    ]);
    expect(messagesOf({ game: "generic", seats: 2, password: "x".repeat(65) })).toEqual([
      GAME_PASSWORD_MESSAGE,
    ]);
    expect(
      messagesOf({ game: "generic", seats: 2, name: "x".repeat(40), password: "abcd" }),
    ).toEqual([]);
  });

  it("calls an unnamed game after its first player", () => {
    expect(gameName(null, "Ana")).toBe("Ana's game");
    expect(gameName("Duel", "Ana")).toBe("Duel");
  });
});
