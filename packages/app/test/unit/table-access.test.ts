import { describe, expect, it } from "vitest";
import {
  denialOf,
  denialOfAnswers,
  gamePathOf,
  liveUrlOf,
  retriesOpening,
  tableAccessOf,
  tablePathOf,
} from "#/logic/table-access.ts";

const trpcError = (code: string) => ({ message: code, data: { code, httpStatus: 401 } });

describe("who a shared table opens for", () => {
  it("[online.open] opens for the game's players, and sends visitors and missing games to the game's page", () => {
    expect(tableAccessOf(undefined)).toBe("opening");
    expect(tableAccessOf({ role: "player" })).toBe("table");
    expect(tableAccessOf({ role: "visitor" })).toBe("game-page");
    expect(tableAccessOf(null)).toBe("game-page");
  });

  it("[result.private] sends someone who isn't in a finished game from its table to its page", () => {
    const finished = { role: "visitor", finished: true } as const;

    expect(tableAccessOf(finished)).toBe("game-page");
  });

  it("[online.open] gives the game's page and its table, with the ID escaped", () => {
    expect(gamePathOf("duel")).toBe("/games/duel");
    expect(tablePathOf("duel")).toBe("/games/duel/table");
    expect(tablePathOf("a/b")).toBe("/games/a%2Fb/table");
  });

  it("[online.open] asks for the game again until it answers, except without a session", () => {
    expect(retriesOpening(null)).toBe(true);
    expect(retriesOpening(new TypeError("Failed to fetch"))).toBe(true);
    expect(retriesOpening(trpcError("INTERNAL_SERVER_ERROR"))).toBe(true);
    expect(retriesOpening(trpcError("UNAUTHORIZED"))).toBe(false);
  });
});

describe("a table the server refuses", () => {
  it("[online.access] reads no session and no seat from the error's code, and anything else as a failed connection", () => {
    expect(denialOf(trpcError("UNAUTHORIZED"))).toBe("signed-out");
    expect(denialOf(trpcError("FORBIDDEN"))).toBe("not-a-player");
    expect(denialOf(trpcError("NOT_FOUND"))).toBeNull();
    expect(denialOf({ data: null })).toBeNull();
    expect(denialOf({ data: {} })).toBeNull();
    expect(denialOf(new Error("The connection dropped"))).toBeNull();
    expect(denialOf(undefined)).toBeNull();
  });

  it("[online.access] reads a no-access answer to a send as no seat, and the other refusals as none", () => {
    expect(
      denialOfAnswers([
        { type: "accepted", seq: 1 },
        { type: "refused", refusal: "no-access" },
      ]),
    ).toBe("not-a-player");
    expect(
      denialOfAnswers([
        { type: "refused", refusal: "not-current" },
        { type: "refused", refusal: "invalid" },
      ]),
    ).toBeNull();
    expect(denialOfAnswers([])).toBeNull();
  });

  it("[online.access] connects to /api/live on the page's own host, encrypted on an https page", () => {
    expect(liveUrlOf({ protocol: "https:", host: "wargaming.example" })).toBe(
      "wss://wargaming.example/api/live",
    );
    expect(liveUrlOf({ protocol: "http:", host: "localhost:5173" })).toBe(
      "ws://localhost:5173/api/live",
    );
  });
});
