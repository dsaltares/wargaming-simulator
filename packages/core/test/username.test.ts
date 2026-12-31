import { describe, expect, it } from "vitest";
import { USERNAME_RULES_MESSAGE, UsernameSchema } from "#/model/username.ts";

const messageFor = (username: string) =>
  UsernameSchema.safeParse(username).error?.issues[0]?.message;

describe("the username's rules", () => {
  it.each(["Ana", "x_1-Y", "a".repeat(20)])(
    "[account.username-rules#format] allows %j, keeping its case",
    (username) => {
      expect(UsernameSchema.parse(username)).toBe(username);
    },
  );

  it.each(["An", "a".repeat(21), "Ana P", "José", ""])(
    '[account.username-rules#format] refuses %j with "Use 3 to 20 letters, digits, _ or -"',
    (username) => {
      expect(messageFor(username)).toBe(USERNAME_RULES_MESSAGE);
    },
  );
});
