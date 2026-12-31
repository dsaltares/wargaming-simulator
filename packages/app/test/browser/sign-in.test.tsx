import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi } from "./fake-api.ts";
import { ANA, expectLocation, header, openPage, submitSignIn } from "./pages-helpers.tsx";

const MISMATCH = "That email and password don't match an account";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";
const TOO_MANY = "Too many attempts. Try again later.";

const formMessage = () => page.getByRole("alert");
const signInButton = () => page.getByRole("button", { name: "Sign in", exact: true });
const signInRequests = (requests: string[]) =>
  requests.filter((request) => request === "POST /api/auth/sign-in/email");

describe("signing in", () => {
  it("[account.sign-in#right] ANA@example.com and its password show /, signed in as Ana", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/sign-in");

    await submitSignIn("ANA@example.com", ANA.password);

    await expectLocation("/");
    await expect.element(header().getByRole("button", { name: "Ana", exact: true })).toBeVisible();
    expect(api.signedInAs()).toBe(ANA.email);
  });

  it("[account.sign-in#wrong] a wrong password and an unknown address both don't match, with no session", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/sign-in");

    await submitSignIn(ANA.email, "a wrong password");
    await expect.element(formMessage()).toHaveTextContent(MISMATCH);
    await submitSignIn("nobody@example.com", ANA.password);

    await expect.poll(() => signInRequests(api.requests)).toHaveLength(2);
    await expect.element(formMessage()).toHaveTextContent(MISMATCH);
    await expectLocation("/sign-in");
    expect(api.signedInAs()).toBeNull();
  });

  it("shows every invalid field's message at once, announced, and sends nothing", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/sign-in");

    await submitSignIn("ana", "");

    const email = page.getByLabelText("Email", { exact: true });
    await expect.element(email).toHaveAttribute("aria-invalid", "true");
    await expect.element(email).toHaveAccessibleDescription("Enter an email address");
    await expect
      .element(page.getByLabelText("Password", { exact: true }))
      .toHaveAccessibleDescription("Enter your password");
    const message = document.getElementById(email.element().getAttribute("aria-describedby") ?? "");
    expect(message?.getAttribute("aria-live")).toBe("polite");
    expect(signInRequests(api.requests)).toEqual([]);
  });

  it("can't be submitted twice at once", async () => {
    const api = createFakeApi({ accounts: [ANA], held: true });
    await openPage(api, "/sign-in");

    await submitSignIn(ANA.email, ANA.password);
    await userEvent.keyboard("{Enter}");
    await userEvent.click(signInButton(), { force: true });

    await expect.element(signInButton()).toBeDisabled();
    expect(signInRequests(api.requests)).toHaveLength(1);
    api.release();
    await expectLocation("/");
    expect(signInRequests(api.requests)).toHaveLength(1);
  });

  it("[account.limits-total#sign-in] says when there were too many attempts", async () => {
    const api = createFakeApi({
      accounts: [ANA],
      refusals: { "POST /api/auth/sign-in/email": 429 },
    });
    await openPage(api, "/sign-in");

    await submitSignIn(ANA.email, ANA.password);

    await expect.element(formMessage()).toHaveTextContent(TOO_MANY);
    expect(api.signedInAs()).toBeNull();
  });

  it("says the server can't be reached when every request fails", async () => {
    await openPage(createFakeApi({ down: true }), "/sign-in");

    await submitSignIn(ANA.email, ANA.password);

    await expect.element(formMessage()).toHaveTextContent(UNREACHABLE);
    await expect.element(signInButton()).toBeEnabled();
  });

  it("says the server can't be reached when it doesn't answer in time", async () => {
    await openPage(createFakeApi({ accounts: [ANA], held: true, timeoutMs: 200 }), "/sign-in");

    await submitSignIn(ANA.email, ANA.password);

    await expect.element(formMessage()).toHaveTextContent(UNREACHABLE);
    await expect.element(signInButton()).toBeEnabled();
  });

  it("links to /sign-up and /forgot-password", async () => {
    await openPage(createFakeApi(), "/sign-in");

    const main = page.getByRole("main");
    await expect
      .element(main.getByRole("link", { name: "Create an account" }))
      .toHaveAttribute("href", "/sign-up");
    await expect
      .element(main.getByRole("link", { name: "Forgot your password?" }))
      .toHaveAttribute("href", "/forgot-password");
  });
});

describe("going back to the page that asked", () => {
  it("[account.return#foreign] a next of another site leads to /", async () => {
    for (const next of ["https%3A%2F%2Fevil.test", "%2F%2Fevil.test", "%2F%5Cevil.test"]) {
      await openPage(createFakeApi({ accounts: [ANA] }), `/sign-in?next=${next}`);

      await submitSignIn(ANA.email, ANA.password);

      await expectLocation("/");
    }
    expect(window.location.host).not.toBe("evil.test");
  });

  it("a next of this app opens that path", async () => {
    await openPage(createFakeApi({ accounts: [ANA] }), "/sign-in?next=%2Faccount%3Ftab%3D1");

    await submitSignIn(ANA.email, ANA.password);

    await expectLocation("/account?tab=1");
  });

  it("[account.return#signed-in] a signed-in player opening /sign-in or /sign-up goes to /", async () => {
    for (const path of ["/sign-in", "/sign-up"]) {
      await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), path);

      await expectLocation("/");
      await expect.element(page.getByRole("link", { name: "Play solo" })).toBeVisible();
    }
  });
});
