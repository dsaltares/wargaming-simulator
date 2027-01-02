import { describe, expect, it } from "vitest";
import { answerOf, retryDelay } from "#/logic/table-connection.ts";

describe("the table's connection", () => {
  it("waits 0.5, 1, 2, 4 and then 8 seconds between attempts", () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(retryDelay)).toEqual([
      500, 1000, 2000, 4000, 8000, 8000, 8000,
    ]);
  });

  it("takes a change back for the server's own refusals as for one that no longer fits", () => {
    expect(answerOf({ type: "accepted", seq: 3 })).toEqual({ accepted: true, seq: 3 });
    expect(answerOf({ type: "refused", refusal: "already-done" })).toEqual({
      accepted: false,
      refusal: "already-done",
    });
    expect(answerOf({ type: "refused", refusal: "invalid" })).toEqual({
      accepted: false,
      refusal: "not-current",
    });
  });

  it("[result.table#server] takes a change back that the server refused because the game is finished", () => {
    expect(answerOf({ type: "refused", refusal: "finished" })).toEqual({
      accepted: false,
      refusal: "not-current",
    });
  });
});
