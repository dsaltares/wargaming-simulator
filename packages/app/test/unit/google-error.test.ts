import { describe, expect, it } from "vitest";
import {
  accountGoogleMessage,
  CONNECT_FAILED_MESSAGE,
  GOOGLE_FAILED_MESSAGE,
  hasGoogleError,
  OTHER_ADDRESS_MESSAGE,
  signInGoogleMessage,
  TAKEN_MESSAGE,
  withoutGoogleError,
} from "#/logic/google-error.ts";

// Where the server sends the browser back, as server/test/auth/google.test.ts sees it.
const CANCELLED = "?next=%2Faccount&error=access_denied";
const ALTERED = "?error=google_failed&error=state_mismatch";
const LATE = "?next=%2Faccount&error=state_mismatch";
const REFUSED = "?next=%2Faccount&error=invalid_code";

describe("Google's errors on /sign-in", () => {
  it("[account.google-failed#cancel] cancelling says nothing, and the address keeps its next", () => {
    expect(signInGoogleMessage(CANCELLED)).toBeNull();
    expect(withoutGoogleError(CANCELLED)).toBe("?next=%2Faccount");
  });

  it("[account.google-failed#altered] an altered or late answer shows the message, and the address loses its error", () => {
    expect(signInGoogleMessage(ALTERED)).toBe(GOOGLE_FAILED_MESSAGE);
    expect(signInGoogleMessage(LATE)).toBe(GOOGLE_FAILED_MESSAGE);
    expect(withoutGoogleError(ALTERED)).toBe("");
    expect(withoutGoogleError(LATE)).toBe("?next=%2Faccount");
  });

  it("[account.google-failed#refused] a code Google refused shows the message", () => {
    expect(signInGoogleMessage(REFUSED)).toBe(GOOGLE_FAILED_MESSAGE);
    expect(withoutGoogleError(REFUSED)).toBe("?next=%2Faccount");
  });

  it("says nothing without an error, and never shows Google's description", () => {
    expect(signInGoogleMessage("?next=%2Faccount")).toBeNull();
    expect(signInGoogleMessage("?error=server_error&error_description=Internal+details")).toBe(
      GOOGLE_FAILED_MESSAGE,
    );
  });

  it("drops error_description too, and knows when there is something to drop", () => {
    const search = "?next=%2Fgames&error=server_error&error_description=details";
    expect(withoutGoogleError(search)).toBe("?next=%2Fgames");
    expect(hasGoogleError(search)).toBe(true);
    expect(hasGoogleError("?next=%2Fgames")).toBe(false);
    expect(hasGoogleError("")).toBe(false);
  });
});

describe("Google's errors on /account", () => {
  it("[account.google-connect#failed] cancelling says nothing, a code Google refused says connecting didn't work, and the address keeps neither", () => {
    expect(accountGoogleMessage("?error=access_denied")).toBeNull();
    expect(accountGoogleMessage("?error=invalid_code&error_description=details")).toBe(
      CONNECT_FAILED_MESSAGE,
    );
    expect(withoutGoogleError("?error=invalid_code&error_description=details")).toBe("");
  });

  it("has its own messages for another address, a Google account taken, and any other failure", () => {
    expect(accountGoogleMessage("?error=email_does_not_match")).toBe(OTHER_ADDRESS_MESSAGE);
    expect(accountGoogleMessage("?error=account_already_linked_to_different_user")).toBe(
      TAKEN_MESSAGE,
    );
    expect(accountGoogleMessage("?error=invalid_code")).toBe(CONNECT_FAILED_MESSAGE);
    expect(accountGoogleMessage("?error=access_denied")).toBeNull();
    expect(accountGoogleMessage("")).toBeNull();
  });
});
