import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, type FakeAccount } from "./fake-api.ts";
import { ANA, expectLocation, openPage, submitSignIn } from "./pages-helpers.tsx";

const PASSWORD = "correct horse battery";
const TOO_MANY = "Too many attempts. Try again later.";
const SIGN_UP = "POST /api/auth/sign-up/email";
const RESEND = "POST /api/auth/send-verification-email";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: PASSWORD,
  username: null,
  confirmed: false,
};

const field = (label: string) => page.getByLabelText(label, { exact: true });
const main = () => page.getByRole("main");
const checkEmail = () => page.getByRole("heading", { name: "Check your email" });
const sendAgain = () => page.getByRole("button", { name: /^(Send it again|Sent)$/ });
const countOf = (requests: string[], request: string) =>
  requests.filter((sent) => sent === request).length;

async function submitSignUp(email: string, password: string, repeatPassword = password) {
  await userEvent.fill(field("Email"), email);
  await userEvent.fill(field("Password"), password);
  await userEvent.fill(field("Repeat password"), repeatPassword);
  await userEvent.click(page.getByRole("button", { name: "Create account" }));
}

describe("signing up", () => {
  it("[account.sign-up#new] reads Check your email, names the lowercased address, and starts no session", async () => {
    const api = createFakeApi();
    await openPage(api, "/sign-up");

    await submitSignUp(" Ana@Example.com ", PASSWORD);

    await expect.element(checkEmail()).toBeVisible();
    await expect.element(main().getByText("ana@example.com", { exact: true })).toBeVisible();
    expect(api.emails).toEqual([{ to: "ana@example.com", subject: "Confirm your email address" }]);
    expect(api.signedInAs()).toBeNull();
    await expectLocation("/sign-up");
  });

  it("[account.sign-up#invalid] shows each invalid field's message, and sends nothing", async () => {
    const api = createFakeApi();
    await openPage(api, "/sign-up");
    const cases = [
      { email: "ana", password: PASSWORD, label: "Email", message: "Enter an email address" },
      { password: "a".repeat(11), label: "Password", message: "Use at least 12 characters" },
      { password: "a".repeat(129), label: "Password", message: "Use at most 128 characters" },
      {
        password: "a".repeat(12),
        repeat: "b".repeat(12),
        label: "Repeat password",
        message: "The passwords don't match",
      },
    ];

    for (const { email = "ana@example.com", password, repeat, label, message } of cases) {
      await submitSignUp(email, password, repeat);
      await expect.element(field(label)).toHaveAccessibleDescription(message);
    }

    expect(countOf(api.requests, SIGN_UP)).toBe(0);
    expect(api.accounts).toEqual([]);
    expect(api.emails).toEqual([]);
  });

  it("shows every invalid field's message at once", async () => {
    const api = createFakeApi();
    await openPage(api, "/sign-up");

    await submitSignUp("ana", "short", "other");

    await expect.element(field("Email")).toHaveAccessibleDescription("Enter an email address");
    await expect
      .element(field("Password"))
      .toHaveAccessibleDescription("Use at least 12 characters");
    await expect
      .element(field("Repeat password"))
      .toHaveAccessibleDescription("The passwords don't match");
    expect(countOf(api.requests, SIGN_UP)).toBe(0);
  });

  it("[account.taken#same-page] an address with an account reads Check your email, as a new one does", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/sign-up");

    await submitSignUp(ANA.email, "another good password");

    await expect.element(checkEmail()).toBeVisible();
    await expect.element(main().getByText(ANA.email, { exact: true })).toBeVisible();
    expect(api.emails).toEqual([{ to: ANA.email, subject: "You already have an account" }]);
  });

  it("says when there were too many attempts", async () => {
    await openPage(createFakeApi({ refusals: { [SIGN_UP]: 429 } }), "/sign-up");

    await submitSignUp("ana@example.com", PASSWORD);

    await expect.element(page.getByRole("alert")).toHaveTextContent(TOO_MANY);
  });

  it("can't be submitted twice at once", async () => {
    const api = createFakeApi({ held: true });
    await openPage(api, "/sign-up");

    await submitSignUp("ana@example.com", PASSWORD);
    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByRole("button", { name: "Create account" })).toBeDisabled();
    api.release();
    await expect.element(checkEmail()).toBeVisible();
    expect(countOf(api.requests, SIGN_UP)).toBe(1);
  });

  it("links to /sign-in", async () => {
    await openPage(createFakeApi(), "/sign-up");

    await expect
      .element(main().getByRole("link", { name: /Sign in/ }))
      .toHaveAttribute("href", "/sign-in");
  });
});

describe("sending the confirmation again", () => {
  it("[account.resend#again] Send it again sends a second email and reads Sent", async () => {
    const api = createFakeApi();
    await openPage(api, "/sign-up");
    await submitSignUp("ana@example.com", PASSWORD);

    await userEvent.click(sendAgain());

    await expect.element(sendAgain()).toHaveTextContent("Sent");
    expect(api.emails).toEqual([
      { to: "ana@example.com", subject: "Confirm your email address" },
      { to: "ana@example.com", subject: "Confirm your email address" },
    ]);
  });

  it("[account.resend#confirmed] reads Sent for a confirmed address, and sends no confirmation", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/sign-up");
    await submitSignUp(ANA.email, "another good password");

    await userEvent.click(sendAgain());

    await expect.element(sendAgain()).toHaveTextContent("Sent");
    expect(countOf(api.requests, RESEND)).toBe(1);
    expect(api.emails).toEqual([{ to: ANA.email, subject: "You already have an account" }]);
  });

  it("can be clicked again once it reads Sent", async () => {
    const api = createFakeApi();
    await openPage(api, "/sign-up");
    await submitSignUp("ana@example.com", PASSWORD);

    await userEvent.click(sendAgain());
    await expect.element(sendAgain()).toHaveTextContent("Sent");
    await userEvent.click(sendAgain());

    await expect.poll(() => countOf(api.requests, RESEND)).toBe(2);
    await expect.element(sendAgain()).toHaveTextContent("Sent");
  });

  it("says when there were too many attempts", async () => {
    const api = createFakeApi({ refusals: { [RESEND]: 429 } });
    await openPage(api, "/sign-up");
    await submitSignUp("ana@example.com", PASSWORD);

    await userEvent.click(sendAgain());

    await expect.element(page.getByRole("alert")).toHaveTextContent(TOO_MANY);
    await expect.element(sendAgain()).toHaveTextContent("Send it again");
  });
});

describe("signing in to an address not yet confirmed", () => {
  it("[account.sign-in#unconfirmed] the right password shows Check your email with no session; a wrong one doesn't match", async () => {
    const api = createFakeApi({ accounts: [BO] });
    await openPage(api, "/sign-in");

    await submitSignIn(BO.email, "a wrong password");
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("That email and password don't match an account");
    await submitSignIn(BO.email, BO.password);

    await expect.element(checkEmail()).toBeVisible();
    await expect.element(main().getByText(BO.email, { exact: true })).toBeVisible();
    expect(api.signedInAs()).toBeNull();
    expect(api.emails).toEqual([]);
  });

  it("Send it again sends the confirmation", async () => {
    const api = createFakeApi({ accounts: [BO] });
    await openPage(api, "/sign-in");
    await submitSignIn(BO.email, BO.password);

    await userEvent.click(sendAgain());

    await expect.element(sendAgain()).toHaveTextContent("Sent");
    expect(api.emails).toEqual([{ to: BO.email, subject: "Confirm your email address" }]);
  });
});
