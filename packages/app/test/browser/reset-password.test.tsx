import { decodeJson } from "@wargaming/core/codec.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { z } from "zod";
import { createFakeApi, type FakeApi } from "./fake-api.ts";
import { ANA, expectLocation, openPage } from "./pages-helpers.tsx";

const TOKEN = "token-abc";
const NEW_PASSWORD = "another good password";
const ResetBodySchema = z.strictObject({ newPassword: z.string(), token: z.string() });
const LINK_EXPIRED = "That link doesn't work any more";

const withResetLink = (signedIn = false): FakeApi =>
  createFakeApi({
    accounts: [ANA],
    resetTokens: { [TOKEN]: ANA.email },
    ...(signedIn ? { signedInAs: ANA.email } : {}),
  });

const passwordOf = (api: FakeApi, email: string) =>
  api.accounts.find((account) => account.email === email)?.password;

async function setPassword(password: string, repeat = password): Promise<void> {
  await userEvent.fill(page.getByLabelText("New password", { exact: true }), password);
  await userEvent.fill(page.getByLabelText("Repeat password", { exact: true }), repeat);
  await userEvent.click(page.getByRole("button", { name: "Set password", exact: true }));
}

async function expectLinkExpired(): Promise<void> {
  await expect.element(page.getByRole("alert")).toHaveTextContent(LINK_EXPIRED);
  await expect
    .element(page.getByRole("main").getByRole("link", { name: "Ask for a new link" }))
    .toHaveAttribute("href", "/forgot-password");
}

describe("setting a new password", () => {
  it("[account.reset#set] another good password opens /sign-in with Your password was changed, signed out", async () => {
    const api = withResetLink(true);
    await openPage(api, `/reset-password?token=${TOKEN}`);

    await setPassword(NEW_PASSWORD);

    await expectLocation("/sign-in?notice=password-changed");
    await expect
      .element(page.getByRole("main").getByRole("status"))
      .toHaveTextContent("Your password was changed");
    await expect.element(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    expect(passwordOf(api, ANA.email)).toBe(NEW_PASSWORD);
    expect(api.signedInAs()).toBeNull();
  });

  it("says when there were too many attempts, and keeps the password", async () => {
    const api = createFakeApi({
      accounts: [ANA],
      resetTokens: { [TOKEN]: ANA.email },
      refusals: { "POST /api/auth/reset-password": 429 },
    });
    await openPage(api, `/reset-password?token=${TOKEN}`);

    await setPassword(NEW_PASSWORD);

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("Too many attempts. Try again later.");
    expect(passwordOf(api, ANA.email)).toBe(ANA.password);
  });

  it("[account.reset#used] a link that already set a password reads That link doesn't work any more", async () => {
    const api = withResetLink();
    await openPage(api, `/reset-password?token=${TOKEN}`);
    await setPassword(NEW_PASSWORD);
    await expectLocation("/sign-in?notice=password-changed");

    await openPage(api, `/reset-password?token=${TOKEN}`);
    await setPassword("a third good password");

    await expectLinkExpired();
    expect(passwordOf(api, ANA.email)).toBe(NEW_PASSWORD);
  });

  it("[account.reset#used] a link the server found expired or altered reads That link doesn't work any more", async () => {
    await openPage(withResetLink(), "/reset-password?error=INVALID_TOKEN");

    await expectLinkExpired();
    expect(page.getByLabelText("New password", { exact: true }).query()).toBeNull();
  });

  it("[account.reset#used] a missing token reads That link doesn't work any more", async () => {
    await openPage(withResetLink(), "/reset-password");

    await expectLinkExpired();
    expect(page.getByLabelText("New password", { exact: true }).query()).toBeNull();
  });

  it("[account.reset#confirms] sends the token with the new password, so the server can confirm the address", async () => {
    const api = withResetLink();
    await openPage(api, `/reset-password?token=${TOKEN}`);

    await setPassword(NEW_PASSWORD);

    await expectLocation("/sign-in?notice=password-changed");
    const reset = api.outgoing.find(
      ({ url }) => new URL(url).pathname === "/api/auth/reset-password",
    );
    expect(decodeJson(ResetBodySchema, reset?.body ?? "")).toEqual({
      ok: true,
      value: { newPassword: NEW_PASSWORD, token: TOKEN },
    });
  });

  it("checks the new password by the rules of signing up, and sends nothing until it passes", async () => {
    const api = withResetLink();
    await openPage(api, `/reset-password?token=${TOKEN}`);
    const newPassword = page.getByLabelText("New password", { exact: true });
    const repeat = page.getByLabelText("Repeat password", { exact: true });

    await setPassword("x".repeat(11));
    await expect.element(newPassword).toHaveAccessibleDescription("Use at least 12 characters");
    await setPassword("x".repeat(129));
    await expect.element(newPassword).toHaveAccessibleDescription("Use at most 128 characters");
    await setPassword("x".repeat(12), "y".repeat(12));
    await expect.element(repeat).toHaveAccessibleDescription("The passwords don't match");

    expect(api.requests.filter((request) => request.startsWith("POST"))).toEqual([]);
  });

  it("never sends the token to another site, nor lets the browser send it as the referrer", async () => {
    const api = withResetLink();
    await openPage(api, `/reset-password?token=${TOKEN}`);

    await setPassword(NEW_PASSWORD);

    await expectLocation("/sign-in?notice=password-changed");
    expect(api.outgoing.every(({ url }) => new URL(url).origin === window.location.origin)).toBe(
      true,
    );
    await openPage(api, `/reset-password?token=${TOKEN}`);
    const referrer = document.head.querySelector<HTMLMetaElement>('meta[name="referrer"]');
    expect(referrer?.content).toBe("no-referrer");
  });
});
