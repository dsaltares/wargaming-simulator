import {
  ALREADY_FINISHED_MESSAGE,
  PLAYERS_CHANGED_MESSAGE,
} from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import {
  canFinish,
  canOfferFinish,
  choiceOf,
  EMPTY_DRAFT,
  type FinishDraft,
  finishMessageOf,
  finishOptionsOf,
  showsWinners,
  tickWinner,
} from "#/logic/finish-game.ts";
import { FAILED_MESSAGE } from "#/logic/form.ts";

const labels = (players: string[]) => finishOptionsOf(players).map(({ label }) => label);
const optionLabelled = (players: string[], label: string) =>
  finishOptionsOf(players).find((option) => option.label === label)?.value ?? null;
const choose = (draft: FinishDraft, players: string[], label: string): FinishDraft => ({
  ...draft,
  option: optionLabelled(players, label),
});

describe("who is offered Finish game", () => {
  it("[result.finish#alone] a game with only Ana offers no Finish game, with two or more it does", () => {
    expect(canOfferFinish(["Ana"])).toBe(false);
    expect(canOfferFinish(["Ana", "Bo"])).toBe(true);
    expect(canOfferFinish(["Ana", "Bo", "Cy"])).toBe(true);
  });
});

describe("the results to choose from", () => {
  const two = ["Ana", "Bo"];
  const four = ["Ana", "Bo", "Cy", "Di"];

  it("[result.choices#two] offers Ana won, Bo won, Draw and No result, with none chosen and Finish disabled", () => {
    expect(labels(two)).toEqual(["Ana won", "Bo won", "Draw", "No result"]);
    expect(choiceOf(two, EMPTY_DRAFT)).toBeNull();
    expect(canFinish(two, EMPTY_DRAFT)).toBe(false);
    expect(showsWinners(choose(EMPTY_DRAFT, two, "Bo won"))).toBe(false);
  });

  it("[result.choices#two] each option sends its result, and Finish is enabled", () => {
    const sent = ["Ana won", "Bo won", "Draw", "No result"].map((label) =>
      choiceOf(two, choose(EMPTY_DRAFT, two, label)),
    );

    expect(sent).toEqual([
      { type: "won", winners: ["Ana"] },
      { type: "won", winners: ["Bo"] },
      { type: "drawn" },
      { type: "none" },
    ]);
    expect(labels(two).every((label) => canFinish(two, choose(EMPTY_DRAFT, two, label)))).toBe(
      true,
    );
  });

  it("[result.choices#several] with four, Win ticking all and then unticking Bo and Di sends Ana and Cy; none or all disables Finish", () => {
    expect(labels(four)).toEqual(["Win", "Draw", "No result"]);
    const win = choose(EMPTY_DRAFT, four, "Win");
    expect(showsWinners(win)).toBe(true);
    expect(canFinish(four, win)).toBe(false);

    const all = four.reduce((draft, player) => tickWinner(draft, { player, ticked: true }), win);
    expect(canFinish(four, all)).toBe(false);

    const twoOfFour = tickWinner(tickWinner(all, { player: "Bo", ticked: false }), {
      player: "Di",
      ticked: false,
    });
    expect(canFinish(four, twoOfFour)).toBe(true);
    expect(choiceOf(four, twoOfFour)).toEqual({ type: "won", winners: ["Ana", "Cy"] });
  });

  it("[result.choices#several] going to Draw hides the checkboxes, and back to Win sends only the ticked winners, in the order they joined", () => {
    const ticked = tickWinner(
      tickWinner(choose(EMPTY_DRAFT, four, "Win"), { player: "Cy", ticked: true }),
      { player: "Ana", ticked: true },
    );
    const draw = choose(ticked, four, "Draw");
    expect(showsWinners(draw)).toBe(false);
    expect(choiceOf(four, draw)).toEqual({ type: "drawn" });

    const back = choose(draw, four, "Win");
    expect(choiceOf(four, back)).toEqual({ type: "won", winners: ["Ana", "Cy"] });
  });

  it("[result.choices#several] ticking one twice keeps one", () => {
    const win = choose(EMPTY_DRAFT, four, "Win");
    const twice = tickWinner(tickWinner(win, { player: "Bo", ticked: true }), {
      player: "Bo",
      ticked: true,
    });

    expect(choiceOf(four, twice)).toEqual({ type: "won", winners: ["Bo"] });
  });
});

describe("the server's answer", () => {
  it("[result.server#players-changed] someone left: the dialog shows that the players have changed", () => {
    expect(finishMessageOf("players-changed")).toBe(PLAYERS_CHANGED_MESSAGE);
  });

  it("[result.server#same-time] finished by someone else: the dialog shows that it is already finished", () => {
    expect(finishMessageOf("already-finished")).toBe(ALREADY_FINISHED_MESSAGE);
  });

  it("closes on finished and for someone no longer in the game, and shows a failure for a refused result", () => {
    expect(finishMessageOf("finished")).toBeNull();
    expect(finishMessageOf("not-a-player")).toBeNull();
    expect(finishMessageOf(undefined)).toBeNull();
    expect(finishMessageOf("invalid")).toBe(FAILED_MESSAGE);
  });
});
