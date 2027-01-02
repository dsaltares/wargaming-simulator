import { REOPEN_LIMIT_MESSAGE } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import {
  type FinishedGame,
  finishedDetailsOf,
  isFinishedToPlayer,
  REMOVE_KEPT,
  REMOVE_LAST_WARNING,
  removeWarningOf,
  reopenMessageOf,
} from "#/logic/finished-game.ts";

const LONDON = "Europe/London";

const FRIDAY_BATTLE: FinishedGame = {
  id: "game-1",
  game: "triumph",
  name: "Friday battle",
  result: {
    outcome: "won",
    players: [
      { username: "Ana", won: false, conceded: false },
      { username: "Bo", won: true, conceded: false },
    ],
    finishedBy: "Ana",
    finishedAt: "2027-01-02T10:00:00.000Z",
  },
  keptByOthers: true,
};

const names = (game: FinishedGame) =>
  finishedDetailsOf(game, LONDON).players.map(({ name }) => name);

describe("a finished game's page", () => {
  it("[result.page#player] reads its name, pack, result, who finished it and when, and its players", () => {
    expect(finishedDetailsOf(FRIDAY_BATTLE, LONDON)).toEqual({
      name: "Friday battle",
      pack: "Triumph!",
      result: "Bo won",
      finished: "Finished by Ana on 2 January 2027",
      players: [
        { position: 0, name: "Ana" },
        { position: 1, name: "Bo" },
      ],
    });
  });

  it("[result.page#free-seat] reads nothing about seats, however many the game had", () => {
    const details = finishedDetailsOf({ ...FRIDAY_BATTLE, game: "generic" }, LONDON);
    const texts = [details.name, details.pack, details.result, details.finished];

    expect(texts.join(" ")).not.toMatch(/players|seat|of 4/);
    expect(Object.keys(details)).toEqual(["name", "pack", "result", "finished", "players"]);
  });

  it("[result.page] gives the day in the browser's time zone", () => {
    const late = {
      ...FRIDAY_BATTLE,
      result: { ...FRIDAY_BATTLE.result, finishedAt: "2027-01-02T23:30:00.000Z" },
    };

    expect(finishedDetailsOf(late, "Europe/Madrid").finished).toBe(
      "Finished by Ana on 3 January 2027",
    );
  });

  it("[result.page] reads an abandoned game as finished on its date, by nobody", () => {
    const abandoned = {
      ...FRIDAY_BATTLE,
      result: { ...FRIDAY_BATTLE.result, outcome: "abandoned" as const, finishedBy: null },
    };

    expect(finishedDetailsOf(abandoned, LONDON)).toMatchObject({
      result: "Abandoned",
      finished: "Finished on 2 January 2027",
    });
  });

  it("[result.text#renamed] reads the username the server sends now", () => {
    const renamed = structuredClone(FRIDAY_BATTLE);
    renamed.result.players[1] = { username: "Bob", won: true, conceded: false };

    expect(finishedDetailsOf(renamed, LONDON).result).toBe("Bob won");
    expect(names(renamed)).toEqual(["Ana", "Bob"]);
  });

  it("[result.deleted-player#shown] reads a deleted finisher and winner as Deleted player", () => {
    const deleted: FinishedGame = {
      ...FRIDAY_BATTLE,
      result: {
        ...FRIDAY_BATTLE.result,
        players: [
          { username: null, won: true, conceded: false },
          { username: "Bo", won: false, conceded: false },
        ],
        finishedBy: null,
      },
    };

    expect(finishedDetailsOf(deleted, LONDON)).toMatchObject({
      result: "Deleted player won",
      finished: "Finished by Deleted player on 2 January 2027",
    });
    expect(names(deleted)).toEqual(["Deleted player", "Bo"]);
  });

  it("[result.deleted-player] tells two deleted players apart by their position", () => {
    const players = [
      { username: null, won: true, conceded: false },
      { username: null, won: false, conceded: false },
    ];
    const details = finishedDetailsOf(
      { ...FRIDAY_BATTLE, result: { ...FRIDAY_BATTLE.result, players } },
      LONDON,
    );

    expect(details.players.map(({ position }) => position)).toEqual([0, 1]);
  });

  it("[result.page] tells a finished game's player from the other answers", () => {
    expect(isFinishedToPlayer(FRIDAY_BATTLE)).toBe(true);
    expect(isFinishedToPlayer({ role: "visitor", finished: true })).toBe(false);
    expect(isFinishedToPlayer({ role: "player", id: "game-1", inviteToken: "secret" })).toBe(false);
  });
});

describe("removing it", () => {
  it("[result.remove#one] says the others keep it while anyone else has it", () => {
    expect(removeWarningOf(FRIDAY_BATTLE)).toBe(REMOVE_KEPT);
  });

  it("[result.remove#last] says it will be deleted when nobody else has kept it", () => {
    expect(removeWarningOf({ ...FRIDAY_BATTLE, keptByOthers: false })).toBe(
      "Nobody else has kept this game, so it will be deleted.",
    );
    expect(REMOVE_LAST_WARNING).toBe("Nobody else has kept this game, so it will be deleted.");
  });
});

describe("reopening it", () => {
  it("[result.reopen#limit] keeps the dialog open with the message when a player is in 20 games", () => {
    expect(reopenMessageOf("too-many-games")).toBe(REOPEN_LIMIT_MESSAGE);
    expect(REOPEN_LIMIT_MESSAGE).toBe(
      "A player in this game is already in 20 games, so it can't be reopened.",
    );
  });

  it("[result.reopen] closes the dialog and shows the game as it now is for every other answer", () => {
    expect(reopenMessageOf("reopened")).toBeNull();
    expect(reopenMessageOf("not-finished")).toBeNull();
    expect(reopenMessageOf("not-a-player")).toBeNull();
  });
});
