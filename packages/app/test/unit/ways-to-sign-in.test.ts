import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import { GOOGLE_CONNECT_START } from "#/logic/google-sign-in.ts";
import {
  CHANGE_PASSWORD,
  disconnectFailureMessage,
  SET_PASSWORD,
  SET_PASSWORD_FIRST,
  waysToSignIn,
} from "#/logic/ways-to-sign-in.ts";

const PASSWORD_ONLY = { password: true, google: false };
const GOOGLE_ONLY = { password: false, google: true };
const BOTH = { password: true, google: true };
const answered = { methodsFailed: false };

describe("the account page's ways to sign in", () => {
  it('a player with a password sees "Change password"', () => {
    expect(waysToSignIn({ ...answered, offersGoogle: false, methods: PASSWORD_ONLY })).toEqual({
      passwordLink: CHANGE_PASSWORD,
      google: null,
    });
  });

  it('[account.page#google] an account made with Google shows "Set a password" and "Disconnect Google", and not "Change password"', () => {
    const ways = waysToSignIn({ ...answered, offersGoogle: true, methods: GOOGLE_ONLY });

    expect(ways.passwordLink).toBe(SET_PASSWORD);
    expect(ways.google).toMatch(/^disconnect/);
  });

  it("[account.google-disconnect#only-way] disconnecting is disabled without a password, and the server's refusal says to set one first", () => {
    expect(waysToSignIn({ ...answered, offersGoogle: true, methods: GOOGLE_ONLY }).google).toBe(
      "disconnect-disabled",
    );
    expect(waysToSignIn({ ...answered, offersGoogle: true, methods: BOTH }).google).toBe(
      "disconnect",
    );
    expect(disconnectFailureMessage({ kind: "status", status: 400 })).toBe(SET_PASSWORD_FIRST);
  });

  it('an account without Google gets "Connect Google", which comes back to /account also when it fails', () => {
    expect(waysToSignIn({ ...answered, offersGoogle: true, methods: PASSWORD_ONLY }).google).toBe(
      "connect",
    );
    expect(GOOGLE_CONNECT_START.callbackURL).toBe("/account");
    expect(GOOGLE_CONNECT_START.errorCallbackURL).toBe("/account");
  });

  it("[server.google#unset] no Google button without Google's settings, also for an account that has Google connected", () => {
    for (const methods of [PASSWORD_ONLY, GOOGLE_ONLY, BOTH]) {
      expect(waysToSignIn({ ...answered, offersGoogle: false, methods }).google).toBeNull();
    }
  });

  it("shows no Google button until both answers are in, nor when the server can't say", () => {
    expect(waysToSignIn({ ...answered, offersGoogle: undefined, methods: BOTH }).google).toBeNull();
    expect(waysToSignIn({ ...answered, offersGoogle: true, methods: undefined }).google).toBeNull();
    expect(
      waysToSignIn({ offersGoogle: true, methods: undefined, methodsFailed: true }).google,
    ).toBeNull();
  });

  it("shows no password link while the answer loads, and the usual one when it fails", () => {
    expect(
      waysToSignIn({ offersGoogle: true, methods: undefined, methodsFailed: false }).passwordLink,
    ).toBeNull();
    expect(
      waysToSignIn({ offersGoogle: true, methods: undefined, methodsFailed: true }).passwordLink,
    ).toBe(CHANGE_PASSWORD);
  });

  it("says why disconnecting failed otherwise", () => {
    expect(disconnectFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
    expect(disconnectFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
  });
});
