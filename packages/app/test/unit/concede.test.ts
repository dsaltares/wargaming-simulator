import { choiceOutcome, resultPlayers } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { CONCEDED, canOfferConcede, concedeQuestionOf } from "#/logic/concede.ts";
import { resultText } from "#/logic/result-text.ts";

describe("conceding", () => {
  it("[result.concede#two] Ana is asked whether Bo wins, and the result reads Bo won, Ana conceded", () => {
    const players = ["Ana", "Bo"];
    expect(canOfferConcede(players)).toBe(true);
    expect(concedeQuestionOf(players, "Ana")).toBe("Concede this game? Bo wins.");
    expect(concedeQuestionOf(players, "Bo")).toBe("Concede this game? Ana wins.");
    const result = {
      outcome: choiceOutcome(CONCEDED),
      players: resultPlayers(players, CONCEDED, "Ana"),
      finishedBy: "Ana",
      finishedAt: "2027-01-02T12:00:00.000Z",
    };
    expect(resultText(result)).toBe("Bo won, Ana conceded");
  });

  it("[result.concede#three] a game of Ana, Bo and Cy offers no Concede, nor one of Ana alone", () => {
    expect(canOfferConcede(["Ana", "Bo", "Cy"])).toBe(false);
    expect(canOfferConcede(["Ana"])).toBe(false);
  });
});
