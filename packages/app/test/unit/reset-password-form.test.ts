import { describe, expect, it } from "vitest";
import { ForgotPasswordFormSchema } from "#/logic/forgot-password-form.ts";
import { readForm, TOO_MANY_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import {
  ResetPasswordFormSchema,
  resetOutcomeOf,
  resetTokenOf,
} from "#/logic/reset-password-form.ts";
import { signInNoticeOf } from "#/logic/sign-in-form.ts";

describe("the forgot-password form", () => {
  it("trims and lowercases the email", () => {
    expect(readForm(ForgotPasswordFormSchema, { email: " Ana@Example.com " })).toEqual({
      errors: {},
      value: { email: "ana@example.com" },
    });
  });
});

describe("the reset-password form", () => {
  it("accepts 12 to 128 characters typed twice", () => {
    for (const password of ["x".repeat(12), "x".repeat(128)]) {
      expect(
        readForm(ResetPasswordFormSchema, { password, repeatPassword: password }).value,
      ).toEqual({
        password,
        repeatPassword: password,
      });
    }
  });

  it("gives the messages of signing up", () => {
    const errorsOf = (password: string, repeatPassword = password) =>
      readForm(ResetPasswordFormSchema, { password, repeatPassword }).errors;
    expect(errorsOf("x".repeat(11))).toEqual({ password: "Use at least 12 characters" });
    expect(errorsOf("x".repeat(129))).toEqual({ password: "Use at most 128 characters" });
    expect(errorsOf("x".repeat(12), "y".repeat(12))).toEqual({
      repeatPassword: "The passwords don't match",
    });
  });

  it("[account.reset#used] treats a refused token as a link that doesn't work any more", () => {
    expect(resetOutcomeOf({ kind: "status", status: 400 })).toEqual({ kind: "link-expired" });
    expect(resetOutcomeOf(null)).toEqual({ kind: "set" });
    expect(resetOutcomeOf({ kind: "status", status: 429 })).toEqual({
      kind: "message",
      message: TOO_MANY_MESSAGE,
    });
    expect(resetOutcomeOf({ kind: "unreachable" })).toEqual({
      kind: "message",
      message: UNREACHABLE_MESSAGE,
    });
  });

  it("[account.reset#used] reads the token only from a link the server let through", () => {
    expect(resetTokenOf(new URLSearchParams("token=abc"))).toBe("abc");
    expect(resetTokenOf(new URLSearchParams("error=INVALID_TOKEN"))).toBeNull();
    expect(resetTokenOf(new URLSearchParams("token="))).toBeNull();
    expect(resetTokenOf(new URLSearchParams(""))).toBeNull();
  });
});

describe("the sign-in notice", () => {
  it("[account.reset#set] says Your password was changed, and nothing for an unknown notice", () => {
    expect(signInNoticeOf("password-changed")).toBe("Your password was changed");
    expect(signInNoticeOf("toString")).toBeNull();
    expect(signInNoticeOf(null)).toBeNull();
  });
});
