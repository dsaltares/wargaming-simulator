import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, readForm, TOO_MANY_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import {
  isUnconfirmed,
  LINK_FAILED_NOTICE,
  MISMATCH_MESSAGE,
  SignInFormSchema,
  signInFailureMessage,
  signInNoticeOf,
} from "#/logic/sign-in-form.ts";

describe("the sign-in form", () => {
  it("trims and lowercases the email", () => {
    expect(
      readForm(SignInFormSchema, { email: " ANA@example.com ", password: "correct horse battery" }),
    ).toEqual({
      errors: {},
      value: { email: "ana@example.com", password: "correct horse battery" },
    });
  });

  it("gives every invalid field its message at once", () => {
    expect(readForm(SignInFormSchema, { email: "ana", password: "" })).toEqual({
      errors: { email: "Enter an email address", password: "Enter your password" },
      value: null,
    });
  });

  it("[account.sign-in#wrong] says a refused email and password don't match an account", () => {
    expect(signInFailureMessage({ kind: "status", status: 401 })).toBe(
      "That email and password don't match an account",
    );
    expect(MISMATCH_MESSAGE).toBe("That email and password don't match an account");
  });

  it("says when the server can't be reached, refuses for too many attempts, or fails", () => {
    expect(signInFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(signInFailureMessage({ kind: "status", status: 429 })).toBe(TOO_MANY_MESSAGE);
    expect(signInFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
  });

  it("[account.sign-in#unconfirmed] tells the right password for an unconfirmed address by its 403", () => {
    expect(isUnconfirmed({ kind: "status", status: 403 })).toBe(true);
    expect(isUnconfirmed({ kind: "status", status: 401 })).toBe(false);
    expect(isUnconfirmed({ kind: "unreachable" })).toBe(false);
    expect(isUnconfirmed("busy")).toBe(false);
  });
});

describe("the notice /sign-in opens with", () => {
  it("[account.confirm#expired] says a failed confirmation link doesn't work any more", () => {
    expect(signInNoticeOf(LINK_FAILED_NOTICE)).toBe(
      "That link doesn't work any more. Sign in to get a new one.",
    );
  });
});
