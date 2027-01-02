import { describe, expect, it } from "vitest";
import {
  choiceOutcome,
  FinishInputSchema,
  GameResultSchema,
  resultError,
  resultPlayers,
} from "#/model/game-result.ts";

const FOUR = ["Ana", "Bo", "Cy", "Di"];

describe("what a browser may send to finish a game", () => {
  it("[result.server] takes a win, a draw, no result and conceding", () => {
    for (const result of [
      { type: "won", winners: ["Bo"] },
      { type: "drawn" },
      { type: "none" },
      { type: "conceded" },
    ]) {
      expect(FinishInputSchema.safeParse({ id: "g", players: FOUR, result }).success).toBe(true);
    }
  });

  it("[result.server] refuses abandoned, which only the server records", () => {
    const input = { id: "g", players: FOUR, result: { type: "abandoned" } };
    expect(FinishInputSchema.safeParse(input).success).toBe(false);
  });

  it("[result.server] refuses extra fields", () => {
    const input = { id: "g", players: FOUR, result: { type: "drawn", winners: ["Bo"] } };
    expect(FinishInputSchema.safeParse(input).success).toBe(false);
  });
});

describe("the results a game can have", () => {
  it.each([[["Bo"]], [["Ana", "Cy"]], [["Di", "Bo", "Ana"]]])(
    "[result.choices] accepts %j as winners of four",
    (winners) => {
      expect(resultError(FOUR, { type: "won", winners })).toBeNull();
    },
  );

  it("[result.choices] accepts a draw and no result", () => {
    expect(resultError(FOUR, { type: "drawn" })).toBeNull();
    expect(resultError(FOUR, { type: "none" })).toBeNull();
  });

  it("[result.server] refuses no winner, all of them, one twice and someone else", () => {
    expect(resultError(FOUR, { type: "won", winners: [] })).toBe("no-winner");
    expect(resultError(FOUR, { type: "won", winners: ["Di", "Cy", "Bo", "Ana"] })).toBe("all-won");
    expect(resultError(FOUR, { type: "won", winners: ["Bo", "Bo"] })).toBe("repeated-winner");
    expect(resultError(FOUR, { type: "won", winners: ["Eve"] })).toBe("not-a-player");
  });

  it("[result.server] refuses conceding unless there are exactly two", () => {
    expect(resultError(["Ana", "Bo"], { type: "conceded" })).toBeNull();
    expect(resultError(["Ana", "Bo", "Cy"], { type: "conceded" })).toBe("not-two-players");
  });

  it("[result.server] refuses any result with fewer than two players", () => {
    expect(resultError(["Ana"], { type: "drawn" })).toBe("too-few-players");
    expect(resultError(["Ana"], { type: "conceded" })).toBe("too-few-players");
    expect(resultError([], { type: "none" })).toBe("too-few-players");
  });
});

describe("the players of a result", () => {
  it("[result.text] keeps the order they joined, whatever order the winners were sent in", () => {
    const players = resultPlayers(FOUR, { type: "won", winners: ["Di", "Bo", "Ana"] }, "Cy");
    expect(players).toEqual([
      { username: "Ana", won: true, conceded: false },
      { username: "Bo", won: true, conceded: false },
      { username: "Cy", won: false, conceded: false },
      { username: "Di", won: true, conceded: false },
    ]);
  });

  it("[result.text] makes the other player the winner and the sender the one who conceded", () => {
    expect(resultPlayers(["Ana", "Bo"], { type: "conceded" }, "Ana")).toEqual([
      { username: "Ana", won: false, conceded: true },
      { username: "Bo", won: true, conceded: false },
    ]);
    expect(choiceOutcome({ type: "conceded" })).toBe("won");
  });

  it("[result.text] has nobody winning a draw", () => {
    const players = resultPlayers(["Ana", "Bo"], { type: "drawn" }, "Ana");
    expect(players.every(({ won, conceded }) => !won && !conceded)).toBe(true);
    expect(choiceOutcome({ type: "drawn" })).toBe("drawn");
  });

  it("[result.text] keeps a deleted player as a null username", () => {
    const result = {
      outcome: "won",
      players: [
        { username: null, won: true, conceded: false },
        { username: "Bo", won: false, conceded: false },
      ],
      finishedBy: null,
      finishedAt: "2027-01-02T10:00:00.000Z",
    };
    expect(GameResultSchema.parse(result)).toEqual(result);
  });
});
