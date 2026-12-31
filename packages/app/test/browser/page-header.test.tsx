import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi } from "./fake-api.ts";
import { ANA, expectLocation, header, openPage } from "./pages-helpers.tsx";

const link = (name: string) => header().getByRole("link", { name, exact: true });

describe("the page header", () => {
  it('[page.header#signed-out] a signed-out browser sees "Wargaming Simulator", "Sign in" and "Sign up"', async () => {
    await openPage(createFakeApi(), "/");

    await expect.element(link("Wargaming Simulator")).toBeVisible();
    await expect.element(link("Sign in")).toBeVisible();
    await expect.element(link("Sign up")).toBeVisible();
  });

  it('[page.header#signed-in] Ana\'s button opens "Account" and "Sign out", with no "Sign in" or "Sign up"', async () => {
    await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), "/");

    await userEvent.click(header().getByRole("button", { name: "Ana", exact: true }));

    const menu = page.getByRole("menu");
    await expect.element(menu).toBeVisible();
    const items = [...menu.element().querySelectorAll('[role="menuitem"]')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual(["Account", "Sign out"]);
    expect(menu.getByRole("menuitem", { name: "Account" }).element().getAttribute("href")).toBe(
      "/account",
    );
    expect(link("Sign in").query()).toBeNull();
    expect(link("Sign up").query()).toBeNull();
  });

  it('shows neither "Sign in" nor the username while the session loads', async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email, held: true });
    await openPage(api, "/");

    await expect.poll(() => api.requests).toContain("GET /api/auth/get-session");
    await expect.element(link("Wargaming Simulator")).toBeVisible();
    expect(link("Sign in").query()).toBeNull();
    expect(link("Sign up").query()).toBeNull();

    api.release();
    await expect.element(header().getByRole("button", { name: "Ana", exact: true })).toBeVisible();
    expect(link("Sign in").query()).toBeNull();
  });

  it("[account.sign-out#one-browser] Sign out ends this browser's session and opens /", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/nope");

    await userEvent.click(header().getByRole("button", { name: "Ana", exact: true }));
    await userEvent.click(page.getByRole("menuitem", { name: "Sign out" }));

    await expectLocation("/");
    await expect.element(link("Sign in")).toBeVisible();
    expect(api.signedInAs()).toBeNull();
    expect(api.requests).toContain("POST /api/auth/sign-out");
  });

  it("Sign out with the server unreachable opens / and still shows the player", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/nope");
    const ana = header().getByRole("button", { name: "Ana", exact: true });
    await userEvent.click(ana);
    api.goDown();

    await userEvent.click(page.getByRole("menuitem", { name: "Sign out" }));

    await expectLocation("/");
    await expect.element(ana).toBeVisible();
    expect(api.requests).toContain("POST /api/auth/sign-out");
    expect(api.signedInAs()).toBe(ANA.email);
  });

  it('[page.header#no-username] at /privacy, a player without a username sees "Wargaming Simulator" and "Sign out"', async () => {
    const api = createFakeApi({
      accounts: [{ ...ANA, username: null }],
      signedInAs: ANA.email,
    });
    await openPage(api, "/privacy");

    await expect.element(link("Wargaming Simulator")).toBeVisible();
    await expect.element(header().getByRole("button", { name: "Sign out" })).toBeVisible();
    expect(link("Sign in").query()).toBeNull();
    expect(header().getByRole("button").all()).toHaveLength(1);
  });
});

describe("pages when the accounts don't answer", () => {
  it('[page.home#api-down] / shows "Play solo" and "Sign in"', async () => {
    await openPage(createFakeApi({ down: true }), "/");

    await expect.element(page.getByRole("link", { name: "Play solo" })).toBeVisible();
    await expect.element(link("Sign in")).toBeVisible();
  });

  it("[page.table#api-down] /play shows the toolbar and a new game, with no message", async () => {
    const api = createFakeApi({ down: true });
    await openPage(api, "/play?lighting=basic");

    await expect.element(page.getByRole("toolbar")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Game", exact: true })).toBeVisible();
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(0);
    expect(document.querySelector('[role="alert"], [role="dialog"]')).toBeNull();
    expect(api.requests).toEqual([]);
  });

  it("[page.table] /play sends no request to /api/", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/play?lighting=basic");

    await expect.element(page.getByRole("toolbar")).toBeVisible();
    expect(api.requests).toEqual([]);
    const apiResources = performance
      .getEntriesByType("resource")
      .filter((entry) => new URL(entry.name).pathname.startsWith("/api/"));
    expect(apiResources).toEqual([]);
  });
});
