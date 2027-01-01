import { describe, expect, it } from "vitest";
import { nextPathOf } from "#/logic/next-path.ts";

describe("where signing in leads", () => {
  it("[account.return#foreign] ignores a next of another site", () => {
    expect(nextPathOf("https://evil.test")).toBe("/");
    expect(nextPathOf("//evil.test")).toBe("/");
    expect(nextPathOf("/\\evil.test")).toBe("/");
    expect(nextPathOf("/\t/evil.test")).toBe("/");
    expect(nextPathOf("javascript:alert(1)")).toBe("/");
  });

  it("[account.username-choose#foreign] choosing a username at /username?next=https%3A%2F%2Fevil.test leads to /", () => {
    const next = new URLSearchParams("next=https%3A%2F%2Fevil.test").get("next");
    expect(nextPathOf(next)).toBe("/");
  });

  it("follows a path of this app, with its query and fragment", () => {
    expect(nextPathOf("/account")).toBe("/account");
    expect(nextPathOf("/lobby?game=1#chat")).toBe("/lobby?game=1#chat");
  });

  it("leads to / with no next, or an empty one", () => {
    expect(nextPathOf(null)).toBe("/");
    expect(nextPathOf("")).toBe("/");
  });
});
