import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi } from "./fake-api.ts";
import { ANA, expectLocation, header, openPage } from "./pages-helpers.tsx";

const RULES = "Use 3 to 20 letters, digits, _ or -";
const TAKEN = "That username is taken";
const LINK_FAILED = "That link doesn't work any more. Sign in to get a new one.";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";

const NEW_PLAYER = { ...ANA, username: null };
const usernameField = () => page.getByLabelText("Username", { exact: true });
const continueButton = () => page.getByRole("button", { name: "Continue", exact: true });
const setUsernameRequests = (requests: string[]) =>
  requests.filter((request) => request === "POST /api/trpc/account.setUsername");

/** A player who has just confirmed their address: signed in, with no username yet. */
function newPlayerApi(options: Parameters<typeof createFakeApi>[0] = {}) {
  return createFakeApi({ accounts: [NEW_PLAYER], signedInAs: NEW_PLAYER.email, ...options });
}

async function chooseUsername(username: string): Promise<void> {
  await userEvent.fill(usernameField(), username);
  await userEvent.click(continueButton());
}

describe("choosing a username", () => {
  it("[account.confirm#link] the confirmed player, signed in, is asked for a username at /username", async () => {
    await openPage(newPlayerApi(), "/username");

    await expect.element(usernameField()).toBeVisible();
    await expect.element(header().getByRole("button", { name: "Sign out" })).toBeVisible();
    await expectLocation("/username");
  });

  it('[account.username-choose#first] Ana and "Continue" show /, signed in as Ana, without a reload', async () => {
    const api = newPlayerApi();
    await openPage(api, "/username");

    await chooseUsername("Ana");

    await expectLocation("/");
    await expect.element(header().getByRole("button", { name: "Ana", exact: true })).toBeVisible();
    expect(api.accounts[0]?.username).toBe("Ana");
  });

  it("[account.username-choose#required] / and /account show /username", async () => {
    await openPage(newPlayerApi(), "/");
    await expectLocation("/username");
    await expect.element(usernameField()).toBeVisible();

    await openPage(newPlayerApi(), "/account");
    await expectLocation("/username");
    await expect.element(usernameField()).toBeVisible();
  });

  it("[account.username-choose#required] /privacy shows the privacy page", async () => {
    await openPage(newPlayerApi(), "/privacy");

    await expect.element(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
    await expect.element(header().getByRole("button", { name: "Sign out" })).toBeVisible();
    await expectLocation("/privacy");
  });

  it("[account.username-choose#required] /play shows the table", async () => {
    await openPage(newPlayerApi(), "/play?lighting=basic");

    await expect.element(page.getByRole("toolbar")).toBeVisible();
    await expectLocation("/play?lighting=basic");
  });

  it(`[account.username-rules#format] Ana P is refused with "${RULES}" before anything is sent`, async () => {
    const api = newPlayerApi();
    await openPage(api, "/username");

    await chooseUsername("Ana P");

    await expect.element(usernameField()).toHaveAccessibleDescription(RULES);
    await expect.element(usernameField()).toHaveAttribute("aria-invalid", "true");
    expect(setUsernameRequests(api.requests)).toEqual([]);
    await expectLocation("/username");
  });

  it(`[account.username-rules#same] ANA is refused with "${TAKEN}" when Ana exists`, async () => {
    const api = createFakeApi({
      accounts: [ANA, { ...NEW_PLAYER, email: "bo@example.com" }],
      signedInAs: "bo@example.com",
    });
    await openPage(api, "/username");

    await chooseUsername("ANA");

    await expect.element(usernameField()).toHaveAccessibleDescription(TAKEN);
    expect(setUsernameRequests(api.requests)).toHaveLength(1);
    expect(api.accounts[1]?.username).toBeNull();
    await expectLocation("/username");
  });

  it("says the server can't be reached when the request fails", async () => {
    const api = newPlayerApi();
    await openPage(api, "/username");
    await expect.element(usernameField()).toBeVisible();
    api.goDown();

    await chooseUsername("Ana");

    await expect.element(page.getByRole("alert")).toHaveTextContent(UNREACHABLE);
    await expect.element(continueButton()).toBeEnabled();
  });

  it("a player who already has a username goes from /username to /account", async () => {
    await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), "/username");

    await expectLocation("/account");
  });
});

describe("following a confirmation link that fails", () => {
  it(`[account.confirm#expired] /username?error= shows /sign-in with "${LINK_FAILED}", and no session`, async () => {
    const api = createFakeApi({ accounts: [{ ...NEW_PLAYER, confirmed: false }] });
    await openPage(api, "/username?error=TOKEN_EXPIRED");

    await expectLocation("/sign-in?notice=link-failed");
    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(LINK_FAILED);
    await expect
      .element(header().getByRole("link", { name: "Sign in", exact: true }))
      .toBeVisible();
    expect(api.signedInAs()).toBeNull();
  });

  it("[account.confirm#again] /username in a browser with no session shows /sign-in", async () => {
    const api = createFakeApi({ accounts: [NEW_PLAYER] });
    await openPage(api, "/username");

    await expectLocation("/sign-in?next=%2Fusername");
    await expect.element(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(page.getByRole("alert").element().textContent).toBe("");
    expect(api.signedInAs()).toBeNull();
  });

  it("/account signed out shows /sign-in, returning to /account", async () => {
    await openPage(createFakeApi({ accounts: [ANA] }), "/account");

    await expectLocation("/sign-in?next=%2Faccount");
  });
});
