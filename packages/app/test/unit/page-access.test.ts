import { describe, expect, it } from "vitest";
import { hasUsername, needsUsername, signInPathFor } from "#/logic/page-access.ts";

describe("who may open which page", () => {
  it("[account.username-choose#required] sends only a signed-in player without a username to choose one", () => {
    expect(needsUsername({ kind: "signed-in", user: { username: null } })).toBe(true);
    expect(needsUsername({ kind: "signed-in", user: {} })).toBe(true);
    expect(needsUsername({ kind: "signed-in", user: { username: "Ana" } })).toBe(false);
    expect(needsUsername({ kind: "signed-out" })).toBe(false);
    expect(needsUsername({ kind: "loading" })).toBe(false);
  });

  it("knows whether a player has a username", () => {
    expect(hasUsername({ username: "Ana" })).toBe(true);
    expect(hasUsername({ username: undefined })).toBe(false);
  });

  it("returns a signed-out visitor to the page they asked for once signed in", () => {
    expect(signInPathFor("/account")).toBe("/sign-in?next=%2Faccount");
    expect(signInPathFor("/account?tab=1")).toBe("/sign-in?next=%2Faccount%3Ftab%3D1");
  });
});
