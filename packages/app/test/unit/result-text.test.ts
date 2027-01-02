import type { FinishChoice, GameResult } from "@wargaming/core/model/game-result.ts";
import { resultPlayers } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { resultDate, resultText } from "#/logic/result-text.ts";

const JOINED = ["Ana", "Bo", "Cy", "Di"];
const FINISHED_AT = "2027-01-02T10:00:00.000Z";

function finished(
  outcome: GameResult["outcome"],
  choice: FinishChoice,
  by = "Cy",
  players = JOINED,
): GameResult {
  return {
    outcome,
    players: resultPlayers(players, choice, by),
    finishedBy: by,
    finishedAt: FINISHED_AT,
  };
}

function deletePlayer(result: GameResult, username: string): void {
  result.players = result.players.map((player) =>
    player.username === username ? { ...player, username: null } : player,
  );
}

describe("how a result reads", () => {
  it("[result.text#forms] reads each form, with winners in the order they joined", () => {
    const results = [
      finished("won", { type: "won", winners: ["Bo"] }),
      finished("won", { type: "won", winners: ["Cy", "Ana"] }),
      finished("won", { type: "won", winners: ["Di", "Bo", "Ana"] }),
      finished("won", { type: "conceded" }, "Ana", ["Ana", "Bo"]),
      finished("drawn", { type: "drawn" }),
      finished("none", { type: "none" }),
      { ...finished("abandoned", { type: "none" }), finishedBy: null },
    ];
    expect(results.map(resultText)).toEqual([
      "Bo won",
      "Ana and Cy won",
      "Ana, Bo and Di won",
      "Bo won, Ana conceded",
      "Draw",
      "No result",
      "Abandoned",
    ]);
  });

  it("[result.text] reads a deleted winner as a deleted player", () => {
    const result = finished("won", { type: "won", winners: ["Bo"] }, "Ana", ["Ana", "Bo"]);
    deletePlayer(result, "Bo");
    expect(resultText(result)).toBe("Deleted player won");
  });

  it("[result.text] reads a deleted player who conceded as a deleted player", () => {
    const result = finished("won", { type: "conceded" }, "Ana", ["Ana", "Bo"]);
    deletePlayer(result, "Ana");
    expect(resultText(result)).toBe("Bo won, Deleted player conceded");
  });
});

describe("the day a game finished", () => {
  it("[result.text] gives the same moment's day in the time zone it is read in", () => {
    const moment = "2027-01-02T03:00:00.000Z";
    expect(resultDate(moment, "Europe/London")).toBe("2 January 2027");
    expect(resultDate(moment, "America/Los_Angeles")).toBe("1 January 2027");
  });
});
