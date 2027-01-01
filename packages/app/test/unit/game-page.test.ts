import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, TOO_MANY_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import {
  GAME_FULL,
  GAME_NOT_FOUND,
  gameDetailsOf,
  gameRequestFailureMessage,
  hasFreeSeat,
  inviteLinkOf,
  joinMessageOf,
  LAST_PLAYER_WARNING,
  leaveWarningOf,
  type ShownGame,
  WRONG_PASSWORD,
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
    expect(leaveWarningOf(SKIRMISH)).toBeNull();
  });

  it("says why leaving failed", () => {
    expect(gameRequestFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(gameRequestFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
  });

  it("has a message for each Join that adds nobody", () => {
    expect(joinMessageOf("full")).toBe(GAME_FULL);
    expect(joinMessageOf("wrong-password")).toBe(WRONG_PASSWORD);
    expect(joinMessageOf("too-many-games")).toBe(GAME_LIMIT_MESSAGE);
    expect(joinMessageOf("too-many-attempts")).toBe(TOO_MANY_MESSAGE);
    expect(joinMessageOf("not-found")).toBe(GAME_NOT_FOUND);
  });
});
