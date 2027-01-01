import { describe, expect, it } from "vitest";
import {
  FAILED_MESSAGE,
  requestFailureMessage,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "#/logic/form.ts";
import { googleStartOf } from "#/logic/google-sign-in.ts";

describe("starting a Google sign-in", () => {
  it("[account.google#next] comes back to the next page, and to /sign-in with the same next when it fails", () => {
    const start = googleStartOf("/account");
    expect(start.callbackURL).toBe("/account");
    expect(start.errorCallbackURL).toBe("/sign-in?next=%2Faccount");
  });

  it("comes back to / and /sign-in without a next", () => {
    const start = googleStartOf(null);
    expect(start.callbackURL).toBe("/");
    expect(start.errorCallbackURL).toBe("/sign-in");
  });

  it("never comes back to another site", () => {
    expect(googleStartOf("https://evil.test").callbackURL).toBe("/");
    expect(googleStartOf("//evil.test").callbackURL).toBe("/");
  });

  it("[account.google-limits#start] says when there were too many attempts", () => {
    expect(requestFailureMessage({ kind: "status", status: 429 })).toBe(TOO_MANY_MESSAGE);
  });

  it("says when the server can't be reached, and something went wrong otherwise", () => {
    expect(requestFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(requestFailureMessage({ kind: "status", status: 404 })).toBe(FAILED_MESSAGE);
  });
});
