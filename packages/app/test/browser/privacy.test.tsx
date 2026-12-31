import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi } from "./fake-api.ts";
import { expectLocation, header, openPage } from "./pages-helpers.tsx";

const ISSUES = "https://github.com/dsaltares/wargaming-simulator/issues";

describe("the privacy page", () => {
  it("[page.privacy#content] opened from /sign-up, names what is stored, Resend, the cookie and 7 months, and links to /account and the issues", async () => {
    await openPage(createFakeApi(), "/sign-up");

    await userEvent.click(page.getByRole("link", { name: "privacy page" }));

    await expectLocation("/privacy");
    const main = page.getByRole("main");
    await expect.element(main.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();
    const text = main.element().textContent;
    for (const stored of [
      "email address",
      "username",
      "hash of your password",
      "IP address",
      "browser",
    ]) {
      expect(text).toContain(stored);
    }
    for (const words of ["Resend", "cookie", "7 months"]) {
      expect(text).toContain(words);
    }
    await expect
      .element(main.getByRole("link", { name: "account page" }))
      .toHaveAttribute("href", "/account");
    await expect
      .element(main.getByRole("link", { name: "GitHub issues" }))
      .toHaveAttribute("href", ISSUES);
  });

  it("has the page header, signed out", async () => {
    await openPage(createFakeApi(), "/privacy");

    await expect.element(header().getByRole("link", { name: "Sign up" })).toBeVisible();
  });
});
