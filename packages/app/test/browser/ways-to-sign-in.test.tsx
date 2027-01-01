import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  createFakeApi,
  type FakeAccount,
  type FakeApi,
  type FakeApiOptions,
  GOOGLE_PAGE,
} from "./fake-api.ts";
import { ANA, expectLocation, openPage, submitSignIn } from "./pages-helpers.tsx";

const CONNECT_FAILED = "Connecting Google didn't work. Try again.";
const OTHER_ADDRESS = "That Google account has a different email address";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";
const METHODS = "GET /api/trpc/account.signInMethods";
const OPTIONS = "GET /api/trpc/account.signInOptions";
const DISCONNECT = "POST /api/trpc/account.disconnectGoogle";

const MADE_WITH_GOOGLE: FakeAccount = { ...ANA, hasPassword: false, google: true };
const WITH_BOTH: FakeAccount = { ...ANA, google: true };

const main = () => page.getByRole("main");
const ways = () => main().getByRole("region", { name: "Ways to sign in" });
const button = (name: string) => main().getByRole("button", { name, exact: true });
const link = (name: string) => main().getByRole("link", { name, exact: true });
const usernameField = () => page.getByLabelText("Username", { exact: true });

/** Waits until every request has an answer, so a missing button isn't merely one still loading. */
async function answered(api: FakeApi): Promise<void> {
  await expect.poll(() => api.requests.includes(OPTIONS)).toBe(true);
  await expect.poll(() => api.unanswered()).toBe(0);
}

async function openAccountPage(
  account: FakeAccount,
  options: FakeApiOptions = {},
  path = "/account",
): Promise<FakeApi> {
  const api = createFakeApi({ accounts: [account], signedInAs: account.email, ...options });
  await openPage(api, path);
  return api;
}

describe("ways to sign in on the account page", () => {
  it('[account.page#google] an account made with Google shows "Set a password", linking to /forgot-password, once the server has said, and "Disconnect Google", and never "Change password"', async () => {
    const api = await openAccountPage(MADE_WITH_GOOGLE, { google: true, held: [METHODS] });
    await expect.element(usernameField()).toHaveValue("Ana");
    expect(
      main()
        .getByRole("link", { name: /password/ })
        .query(),
    ).toBeNull();

    api.release();

    await expect.element(link("Set a password")).toHaveAttribute("href", "/forgot-password");
    await expect.element(button("Disconnect Google")).toBeVisible();
    await answered(api);
    expect(link("Change password").query()).toBeNull();
  });

  it('[account.google-disconnect#only-way] "Disconnect Google" is disabled next to "Set a password first", tied to it for screen readers, and sends nothing', async () => {
    const api = await openAccountPage(MADE_WITH_GOOGLE, { google: true });

    await expect.element(button("Disconnect Google")).toBeDisabled();
    await expect
      .element(button("Disconnect Google"))
      .toHaveAccessibleDescription("Set a password first");
    await userEvent.click(button("Disconnect Google"), { force: true });
    expect(api.requests).not.toContain(DISCONNECT);
  });

  it('[account.google-disconnect#disconnect] a failed request shows a message; then "Disconnect Google" shows "Connect Google" without a reload, still signed in', async () => {
    const api = await openAccountPage(WITH_BOTH, { google: true, down: [DISCONNECT] });
    await userEvent.click(button("Disconnect Google"));
    await expect.element(ways().getByRole("alert")).toHaveTextContent(UNREACHABLE);
    expect(api.accounts[0]?.google).toBe(true);
    api.goUp();

    await userEvent.click(button("Disconnect Google"));

    await expect.element(button("Connect Google")).toBeVisible();
    expect(ways().getByRole("alert").query()).toBeNull();
    await expect.element(link("Change password")).toBeVisible();
    expect(api.accounts[0]?.google).toBe(false);
    expect(api.signedInAs()).toBe(ANA.email);
  });

  it('[account.google-connect#connect] "Connect Google" asks Google to come back to /account, also when it fails, and opens Google\'s page', async () => {
    const api = await openAccountPage(ANA, { google: true });

    await userEvent.click(button("Connect Google"));

    await expect
      .poll(() => api.opened)
      .toEqual([`${GOOGLE_PAGE}?prompt=select_account&state=fake`]);
    const bodies = api.outgoing.filter(({ url }) => url.endsWith("/api/auth/link-social"));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.body).toContain('"provider":"google"');
    expect(bodies[0]?.body).toContain('"callbackURL":"/account"');
    expect(bodies[0]?.body).toContain('"errorCallbackURL":"/account"');
  });
});

describe("coming back to the account page from Google", () => {
  it('[account.google-connect#failed] cancelling shows "Connect Google" and no message; a code Google refused shows the message; both leave the address', async () => {
    await openAccountPage(ANA, { google: true }, "/account?error=access_denied");
    await expectLocation("/account");
    await expect.element(button("Connect Google")).toBeVisible();
    expect(ways().getByRole("alert").query()).toBeNull();

    await openAccountPage(
      ANA,
      { google: true },
      "/account?error=invalid_code&error_description=details",
    );

    await expectLocation("/account");
    await expect.element(ways().getByRole("alert")).toHaveTextContent(CONNECT_FAILED);
    await expect.element(button("Connect Google")).toBeVisible();
    expect(main().getByText("details").query()).toBeNull();
  });

  it("[account.google-connect#other-address] shows why another address wasn't connected", async () => {
    await openAccountPage(ANA, { google: true }, "/account?error=email_does_not_match");

    await expectLocation("/account");
    await expect.element(ways().getByRole("alert")).toHaveTextContent(OTHER_ADDRESS);
  });
});

describe("without Google's settings", () => {
  it("[server.google#unset] /sign-in, /sign-up and the account page of a player with Google connected show no Google button, and signing in with a password works", async () => {
    for (const path of ["/sign-in", "/sign-up"]) {
      const api = createFakeApi({ google: false });
      await openPage(api, path);
      await answered(api);
      expect(
        main()
          .getByRole("button", { name: /Google/ })
          .query(),
      ).toBeNull();
    }

    const api = createFakeApi({ accounts: [WITH_BOTH], google: false });
    await openPage(api, "/account");
    await submitSignIn(ANA.email, ANA.password);
    await expectLocation("/account");
    await expect.element(link("Change password")).toBeVisible();
    await answered(api);
    expect(
      main()
        .getByRole("button", { name: /Google/ })
        .query(),
    ).toBeNull();
  });
});
