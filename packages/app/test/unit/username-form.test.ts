import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, readForm, TOO_MANY_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import { UsernameFormSchema, usernameFailure } from "#/logic/username-form.ts";

const RULES = "Use 3 to 20 letters, digits, _ or -";
const TAKEN = "That username is taken";

describe("the username form", () => {
  it("[account.username-rules#format] keeps the case of a username it allows", () => {
    expect(readForm(UsernameFormSchema, { username: "x_1-Y" })).toEqual({
      errors: {},
      value: { username: "x_1-Y" },
    });
  });

  it("[account.username-rules#format] refuses José with the rules", () => {
    expect(readForm(UsernameFormSchema, { username: "José" })).toEqual({
      errors: { username: RULES },
      value: null,
    });
  });

  it("[account.username-rules#same] puts the server's 409 next to the field as taken", () => {
    expect(usernameFailure({ kind: "status", status: 409 })).toEqual({
      field: TAKEN,
      form: null,
    });
  });

  it("puts the server's refusal of the rules next to the field", () => {
    expect(usernameFailure({ kind: "status", status: 400 })).toEqual({
      field: RULES,
      form: null,
    });
  });

  it("gives the form a message for too many attempts, no answer, or any other refusal", () => {
    expect(usernameFailure({ kind: "status", status: 429 })).toEqual({
      field: undefined,
      form: TOO_MANY_MESSAGE,
    });
    expect(usernameFailure({ kind: "unreachable" })).toEqual({
      field: undefined,
      form: UNREACHABLE_MESSAGE,
    });
    expect(usernameFailure({ kind: "status", status: 500 })).toEqual({
      field: undefined,
      form: FAILED_MESSAGE,
    });
  });
});
