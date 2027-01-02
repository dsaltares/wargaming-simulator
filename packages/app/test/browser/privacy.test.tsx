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

  it("[page.privacy-google#content] opened from /sign-in, names Google's ID as stored, not the name or picture, and what removes the ID", async () => {
    await openPage(createFakeApi(), "/sign-in");

    await userEvent.click(page.getByRole("link", { name: "Privacy" }));

    await expectLocation("/privacy");
    const google = page.getByRole("main").getByRole("region", { name: "Google" });
    await expect.element(google).toBeVisible();
    const text = google.element().textContent;
    for (const words of [
      "tells Google that you use this app",
      "Google's ID for your account",
      "never stores your name or picture",
      "Disconnecting Google on your account page, or deleting your account, removes Google's ID",
    ]) {
      expect(text).toContain(words);
    }
  });

  it("[page.privacy-games#content] names the games a player is in, their names, the password's hash and what each player did, what other players see, and what deleting leaves", async () => {
    await openPage(createFakeApi(), "/privacy");

    const main = page.getByRole("main");
    const games = main.getByRole("region", { name: "Online games" });
    await expect.element(games).toBeVisible();
    const text = games.element().textContent;
    for (const words of [
      "online games you are in",
      "name it was given",
      "hash of a private game's password",
      "What each player did on a game's table and when",
      "Other signed-in players see the names of games and the usernames of their players",
    ]) {
      expect(text).toContain(words);
    }
    const deleting = main.getByRole("region", { name: "Deleting your account" });
    expect(deleting.element().textContent).toContain(
      "What you did on a game's table stays in that game, without your account",
    );
  });

  it("[page.privacy-results#content] names a finished game's result, who finished it, when and who played, who sees them, how long they are kept, and Deleted player", async () => {
    await openPage(createFakeApi(), "/privacy");

    const main = page.getByRole("main");
    const finished = main.getByRole("region", { name: "Finished games" });
    await expect.element(finished).toBeVisible();
    const text = finished.element().textContent;
    for (const words of [
      "its result",
      "who finished it",
      "when",
      "who played it",
      "Only its players see",
      "until each of its players has removed it from their games or deleted their account",
    ]) {
      expect(text).toContain(words);
    }
    const games = main.getByRole("region", { name: "Online games" }).element().textContent;
    expect(games).toContain("while a game is unfinished");
    const deleting = main.getByRole("region", { name: "Deleting your account" });
    expect(deleting.element().textContent).toContain("Deleted player");
  });

  it("[page.header] has the page header, signed out", async () => {
    await openPage(createFakeApi(), "/privacy");

    await expect.element(header().getByRole("link", { name: "Sign up" })).toBeVisible();
  });
});
