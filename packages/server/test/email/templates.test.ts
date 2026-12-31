import { describe, expect, it } from "vitest";
import { escapeHtml, IGNORE_LINE } from "#/email/layout.ts";
import { accountExistsEmail, confirmEmail, resetPasswordEmail } from "#/email/templates.ts";

const PUBLIC_URL = "https://wargames.example";

const EMAILS = [
  ["confirm", confirmEmail(`${PUBLIC_URL}/confirm/abc`), [`${PUBLIC_URL}/confirm/abc`], "1 hour"],
  ["reset", resetPasswordEmail(`${PUBLIC_URL}/reset/abc`), [`${PUBLIC_URL}/reset/abc`], "1 hour"],
  [
    "account exists",
    accountExistsEmail(PUBLIC_URL),
    [`${PUBLIC_URL}/sign-in`, `${PUBLIC_URL}/forgot-password`],
    undefined,
  ],
] as const;

describe("what an email holds", () => {
  it.each(EMAILS)(
    "the %s email holds its links and the ignore line in HTML and text",
    (_name, email, links) => {
      for (const link of links) {
        expect(email.text).toContain(link);
        expect(email.html).toContain(`href="${link}"`);
      }
      expect(email.text).toContain(IGNORE_LINE);
      expect(email.html).toContain(escapeHtml(IGNORE_LINE));
    },
  );

  it.each(EMAILS.filter(([, , , lifetime]) => lifetime !== undefined))(
    "the %s email says how long its link works",
    (_name, email, _links, lifetime) => {
      expect(email.text).toContain(lifetime);
      expect(email.html).toContain(lifetime);
    },
  );

  it("has the subjects the spec names", () => {
    expect(confirmEmail(PUBLIC_URL).subject).toBe("Confirm your email address");
    expect(accountExistsEmail(PUBLIC_URL).subject).toBe("You already have an account");
    expect(resetPasswordEmail(PUBLIC_URL).subject).toBe("Reset your password");
  });

  it("escapes what goes into the HTML", () => {
    const email = confirmEmail(`${PUBLIC_URL}/confirm/"><script>x</script>`);

    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&quot;&gt;&lt;script&gt;");
  });
});
