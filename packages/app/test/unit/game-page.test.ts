import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import {
  gameDetailsOf,
  gameRequestFailureMessage,
  hasFreeSeat,
  inviteLinkOf,
  isFinishedToVisitor,
  LAST_PLAYER_WARNING,
  leaveWarningOf,
  SEAT_FREED,
  type ShownGame,
} from "#/logic/game-page.ts";

const DUEL: ShownGame = {
  id: "duel",
  game: "triumph",
  name: "Duel",
  seats: 2,
  players: ["Ana"],
  isPrivate: true,
};
const SKIRMISH: ShownGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  seats: 3,
  players: ["Ana", "Bo", "Cy"],
  isPrivate: false,
};

describe("a game's page", () => {
  it("shows the name, the pack, Public or Private, the seats taken and the players in the order they joined", () => {
    expect(gameDetailsOf(DUEL)).toEqual({
      name: "Duel",
      details: "Triumph! · Private · 1 of 2 players",
      players: ["Ana"],
    });
    expect(gameDetailsOf(SKIRMISH).details).toBe("Generic · Public · 3 of 3 players");
  });

  it("offers the invite link only while a seat is free", () => {
    expect(hasFreeSeat(DUEL)).toBe(true);
    expect(hasFreeSeat(SKIRMISH)).toBe(false);
  });

  it("builds the invite link at the app's address", () => {
    expect(inviteLinkOf("https://wargaming.example", "duel", "secret_-1")).toBe(
      "https://wargaming.example/games/duel?invite=secret_-1",
    );
  });

  it("warns the last player that the game will be deleted, and nobody else", () => {
    expect(leaveWarningOf(DUEL)).toBe(LAST_PLAYER_WARNING);
    expect(leaveWarningOf(SKIRMISH)).not.toContain(LAST_PLAYER_WARNING);
  });

  it("[result.leave-hint#two] with two players Leave points to Concede; alone it doesn't", () => {
    const pair = { ...DUEL, players: ["Ana", "Bo"] };
    expect(leaveWarningOf(pair)).toBe(
      `${SEAT_FREED} Leaving records no result. To give up, use Concede.`,
    );
    expect(leaveWarningOf(DUEL)).not.toContain("Leaving records no result.");
  });

  it("[result.leave-hint] with three players Leave records no result, without naming Concede", () => {
    expect(leaveWarningOf(SKIRMISH)).toBe(`${SEAT_FREED} Leaving records no result.`);
  });

  it("[result.private] tells the answer about a finished game apart from a game it shows", () => {
    expect(isFinishedToVisitor({ role: "visitor", finished: true })).toBe(true);
    expect(isFinishedToVisitor({ ...DUEL, role: "visitor", needsPassword: false })).toBe(false);
    expect(isFinishedToVisitor({ ...DUEL, role: "player", inviteToken: "secret" })).toBe(false);
  });

  it("says why leaving failed", () => {
    expect(gameRequestFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(gameRequestFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
  });
});
