import { describe, expect, it } from "vitest";
import { NO_PRESENCE, type Presence, playerRows, presenceLost } from "#/logic/players-list.ts";

const anaAndBo = (boConnected: boolean): Presence => ({
  players: [
    { username: "Ana", connected: true },
    { username: "Bo", connected: boConnected },
  ],
  fresh: true,
});

const shown = (presence: Presence, connected = true) =>
  playerRows(presence, { me: "Ana", connected }).map(({ name, mark }) => `${name}: ${mark}`);

describe("the list of players", () => {
  it("[online.presence#arrive] reads Ana (you) connected and Bo away, then Bo connected, in the order they joined", () => {
    expect(shown(anaAndBo(false))).toEqual(["Ana (you): connected", "Bo: away"]);
    expect(shown(anaAndBo(true))).toEqual(["Ana (you): connected", "Bo: connected"]);
  });

  it("[online.presence#arrive] is empty until the server sends the players", () => {
    expect(shown(NO_PRESENCE)).toEqual([]);
  });

  it("[online.presence#arrive] while disconnected nobody shows as connected, Ana included", () => {
    expect(shown(presenceLost(anaAndBo(true)), false)).toEqual(["Ana (you): away", "Bo: away"]);
  });

  it("[online.presence#arrive] once connected again, Bo stays away until the server sends the players", () => {
    const old = presenceLost(anaAndBo(true));
    expect(shown(old)).toEqual(["Ana (you): connected", "Bo: away"]);
    expect(shown({ ...old, fresh: true })).toEqual(["Ana (you): connected", "Bo: connected"]);
  });

  it("[online.presence#arrive] losing presence that is already old keeps the same value", () => {
    const old = presenceLost(anaAndBo(true));
    expect(presenceLost(old)).toBe(old);
  });
});
