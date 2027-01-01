import { describe, expect, it } from "vitest";
import {
  FAILED_MESSAGE,
  readForm,
  requestFailureMessage,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "#/logic/form.ts";
import { SignUpFormSchema } from "#/logic/sign-up-form.ts";

const twice = (password: string) => ({ password, repeatPassword: password });

describe("the sign-up form", () => {
  it("[account.sign-up#new] trims and lowercases the email", () => {
    expect(
      readForm(SignUpFormSchema, {
        email: " Ana@Example.com ",
        ...twice("correct horse battery"),
      }),
    ).toEqual({
      errors: {},
      value: { email: "ana@example.com", ...twice("correct horse battery") },
    });
  });

  it("[account.sign-up#invalid] gives each invalid field its message", () => {
    const errorsOf = (fields: { email: string; password: string; repeatPassword: string }) =>
      readForm(SignUpFormSchema, fields).errors;

    expect(errorsOf({ email: "ana", ...twice("correct horse battery") })).toEqual({
      email: "Enter an email address",
    });
    expect(errorsOf({ email: "ana@example.com", ...twice("a".repeat(11)) })).toEqual({
      password: "Use at least 12 characters",
    });
    expect(errorsOf({ email: "ana@example.com", ...twice("a".repeat(129)) })).toEqual({
      password: "Use at most 128 characters",
    });
    expect(
      errorsOf({
        email: "ana@example.com",
        password: "a".repeat(12),
        repeatPassword: "b".repeat(12),
      }),
    ).toEqual({ repeatPassword: "The passwords don't match" });
  });

  it("allows 12 and 128 characters", () => {
    for (const length of [12, 128]) {
      expect(
        readForm(SignUpFormSchema, { email: "ana@example.com", ...twice("a".repeat(length)) })
          .errors,
      ).toEqual({});
    }
  });

  it("gives every invalid field its message at once", () => {
    expect(
      readForm(SignUpFormSchema, { email: "ana", password: "short", repeatPassword: "other" }),
    ).toEqual({
      errors: {
        email: "Enter an email address",
        password: "Use at least 12 characters",
        repeatPassword: "The passwords don't match",
      },
      value: null,
    });
  });

  it("says when the server can't be reached, refuses for too many attempts, or fails", () => {
    expect(requestFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(requestFailureMessage({ kind: "status", status: 429 })).toBe(TOO_MANY_MESSAGE);
    expect(requestFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
  });
});
