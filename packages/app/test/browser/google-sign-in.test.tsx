import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, GOOGLE_PAGE } from "./fake-api.ts";
import { ANA, expectLocation, openPage, submitSignIn } from "./pages-helpers.tsx";

const GOOGLE_FAILED = "Google sign-in didn't work. Try again.";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";
const TOO_MANY = "Too many attempts. Try again later.";
const START = "POST /api/auth/sign-in/social";
const OPTIONS = "GET /api/trpc/account.signInOptions";

const main = () => page.getByRole("main");
const googleButton = () => main().getByRole("button", { name: "Continue with Google" });
const alertWith = (text: string) => main().getByRole("alert").filter({ hasText: text });
const starts = (requests: string[]) => requests.filter((request) => request === START);

function startBodies(api: ReturnType<typeof createFakeApi>): string[] {
  return api.outgoing
    .filter(({ url }) => url.endsWith("/api/auth/sign-in/social"))
    .map(({ body }) => body);
}

/** Waits for the signInOptions answer, so a missing button isn't merely one still loading. */
async function optionsAnswered(api: ReturnType<typeof createFakeApi>): Promise<void> {
  await expect.poll(() => api.requests.includes(OPTIONS)).toBe(true);
  await expect.poll(() => api.unanswered()).toBe(0);
}

describe("Continue with Google", () => {
  it("[account.google#next] from /account, signed out, asks Google to come back to /account and opens Google's page", async () => {
    const api = createFakeApi({ accounts: [ANA], google: true });
    await openPage(api, "/account");
    await expectLocation("/sign-in?next=%2Faccount");

    await userEvent.click(googleButton());

    await expect
      .poll(() => api.opened)
      .toEqual([`${GOOGLE_PAGE}?prompt=select_account&state=fake`]);
    const [body] = startBodies(api);
    expect(startBodies(api)).toHaveLength(1);
    expect(body).toContain('"provider":"google"');
    expect(body).toContain('"callbackURL":"/account"');
    expect(body).toContain('"errorCallbackURL":"/sign-in?next=%2Faccount"');
  });

  it("is above the form on /sign-in and /sign-up, with 'or' between them", async () => {
    for (const [path, submit] of [
      ["/sign-in", "Sign in"],
      ["/sign-up", "Create account"],
    ] as const) {
      await openPage(createFakeApi({ google: true }), path);

      await expect.element(googleButton()).toBeVisible();
      await expect.element(main().getByText("or", { exact: true })).toBeVisible();
      const form = main().getByRole("button", { name: submit, exact: true }).element();
      const button = googleButton().element();
      expect(button.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("can't start two sign-ins at once", async () => {
    const api = createFakeApi({ google: true, held: [START] });
    await openPage(api, "/sign-in");

    await userEvent.click(googleButton());
    await userEvent.click(googleButton(), { force: true });

    await expect.element(googleButton()).toBeDisabled();
    expect(starts(api.requests)).toHaveLength(1);
    api.release();
    await expect.poll(() => api.opened).toHaveLength(1);
    expect(starts(api.requests)).toHaveLength(1);
  });

  it("can start again when Back brings the page back from the back/forward cache", async () => {
    const api = createFakeApi({ google: true });
    await openPage(api, "/sign-in");
    await userEvent.click(googleButton());
    await expect.poll(() => api.opened).toHaveLength(1);
    await expect.element(googleButton()).toBeDisabled();

    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));

    await expect.element(googleButton()).toBeEnabled();
    await userEvent.click(googleButton());
    await expect.poll(() => api.opened).toHaveLength(2);
  });

  it("says so when the server can't be reached", async () => {
    const api = createFakeApi({ google: true, down: [START] });
    await openPage(api, "/sign-in");

    await userEvent.click(googleButton());

    await expect.element(alertWith(UNREACHABLE)).toBeVisible();
    await expect.element(googleButton()).toBeEnabled();
    expect(api.opened).toEqual([]);
  });

  it("[account.google-limits#start] shows Too many attempts when the server refuses to start another", async () => {
    const api = createFakeApi({ accounts: [ANA], google: true, refusals: { [START]: 429 } });
    await openPage(api, "/sign-in");

    await userEvent.click(googleButton());

    await expect.element(alertWith(TOO_MANY)).toBeVisible();
    expect(api.opened).toEqual([]);
    await submitSignIn(ANA.email, ANA.password);
    await expectLocation("/");
  });
});

describe("without Google sign-in", () => {
  it("[server.google#half] shows no Google button when the server doesn't offer it, and the password form works", async () => {
    const api = createFakeApi({ accounts: [ANA], google: false });
    await openPage(api, "/sign-in");
    await optionsAnswered(api);

    await expect.element(googleButton()).not.toBeInTheDocument();
    await submitSignIn(ANA.email, ANA.password);
    await expectLocation("/");
  });

  it("shows no Google button while the server hasn't said, nor when it can't say", async () => {
    const held = createFakeApi({ google: true, held: [OPTIONS] });
    await openPage(held, "/sign-up");
    await expect.element(main().getByRole("button", { name: "Create account" })).toBeVisible();
    expect(googleButton().query()).toBeNull();
    held.release();

    const down = createFakeApi({ google: true, down: [OPTIONS] });
    await openPage(down, "/sign-in");
    await optionsAnswered(down);
    await expect.element(main().getByRole("button", { name: "Sign in" })).toBeVisible();
    expect(googleButton().query()).toBeNull();
  });
});

describe("coming back from Google without signing in", () => {
  it("after cancelling, shows /sign-in with its next and no message, and signing in there opens /account", async () => {
    const api = createFakeApi({ accounts: [ANA], google: true });
    await openPage(api, "/sign-in?next=%2Faccount&error=access_denied");

    await expectLocation("/sign-in?next=%2Faccount");
    expect(main().getByText(GOOGLE_FAILED).query()).toBeNull();
    await submitSignIn(ANA.email, ANA.password);
    await expectLocation("/account");
  });

  it("[account.google-failed#refused] a code Google refused shows the message, announced, which stays after error is dropped and is gone after a reload", async () => {
    const api = createFakeApi({ accounts: [ANA], google: true });
    await openPage(api, "/sign-in?next=%2Faccount&error=invalid_code&error_description=details");

    await expectLocation("/sign-in?next=%2Faccount");
    await expect.element(alertWith(GOOGLE_FAILED)).toBeVisible();
    expect(main().getByText("details").query()).toBeNull();

    await openPage(api, "/sign-in?next=%2Faccount");
    await expect.element(googleButton()).toBeVisible();
    expect(main().getByText(GOOGLE_FAILED).query()).toBeNull();
  });
});
