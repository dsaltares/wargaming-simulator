import { describe, expect, it } from "vitest";
import { sessionStatus } from "#/logic/session-status.ts";

const ANA = { username: "Ana" };

describe("who is signed in", () => {
  it("is not known while the session loads", () => {
    expect(sessionStatus({ data: null, error: null, isPending: true })).toEqual({
      kind: "loading",
    });
  });

  it("[page.home#api-down] counts a session that failed to load as signed out", () => {
    expect(sessionStatus({ data: null, error: new Error("down"), isPending: false })).toEqual({
      kind: "signed-out",
    });
    expect(
      sessionStatus({ data: { user: ANA }, error: new Error("down"), isPending: false }),
    ).toEqual({ kind: "signed-out" });
  });

  it("is the session's user, or no one", () => {
    expect(sessionStatus({ data: { user: ANA }, error: null, isPending: false })).toEqual({
      kind: "signed-in",
      user: ANA,
    });
    expect(sessionStatus({ data: null, error: null, isPending: false })).toEqual({
      kind: "signed-out",
    });
  });
});
