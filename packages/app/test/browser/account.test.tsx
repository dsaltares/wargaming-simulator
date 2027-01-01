import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, type FakeAccount } from "./fake-api.ts";
import { ANA, expectLocation, header, openPage, submitSignIn } from "./pages-helpers.tsx";

const TAKEN = "That username is taken";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};

const main = () => page.getByRole("main");
const usernameField = () => page.getByLabelText("Username", { exact: true });
const saveButton = () => page.getByRole("button", { name: "Save", exact: true });
const saved = () => main().getByRole("status");
const headerButton = (name: string) => header().getByRole("button", { name, exact: true });

async function saveUsername(username: string): Promise<void> {
  await userEvent.fill(usernameField(), username);
  await userEvent.click(saveButton());
}

describe("the account page", () => {
  it('[account.page#content] shows ana@example.com, "Username" reading Ana, "Change password", "Sign out" and "Delete account…"', async () => {
    await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), "/account");

    await expect.element(main().getByText("ana@example.com", { exact: true })).toBeVisible();
    await expect.element(usernameField()).toHaveValue("Ana");
    await expect.element(saveButton()).toBeVisible();
    await expect
      .element(main().getByRole("link", { name: "Change password" }))
      .toHaveAttribute("href", "/forgot-password");
    await expect.element(main().getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect.element(main().getByRole("button", { name: "Delete account…" })).toBeVisible();
  });

  it("[account.page] shows no other player's email address", async () => {
    await openPage(createFakeApi({ accounts: [ANA, BO], signedInAs: ANA.email }), "/account");

    await expect.element(usernameField()).toHaveValue("Ana");
    expect(document.body.textContent).not.toContain(BO.email);
  });

  it("[account.sign-out] Sign out on the page ends the session and opens /", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/account");

    await userEvent.click(main().getByRole("button", { name: "Sign out" }));

    await expectLocation("/");
    await expect.element(header().getByRole("link", { name: "Sign in" })).toBeVisible();
    await expectLocation("/");
    expect(api.signedInAs()).toBeNull();
  });

  it("[account.username-choose#done] a player with a username who opens /username sees /account", async () => {
    await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), "/username");

    await expectLocation("/account");
    await expect.element(usernameField()).toHaveValue("Ana");
  });

  it("[account.return#account] /account signed out shows /sign-in?next=%2Faccount, and signing in opens /account", async () => {
    await openPage(createFakeApi({ accounts: [ANA] }), "/account");
    await expectLocation("/sign-in?next=%2Faccount");

    await submitSignIn(ANA.email, ANA.password);

    await expectLocation("/account");
    await expect.element(usernameField()).toHaveValue("Ana");
  });
});

describe("changing the username", () => {
  it("[account.rename#frees] Ana saves Anabel and the header shows it at once; then a player with no username gets ana", async () => {
    const newPlayer: FakeAccount = { ...BO, username: null };
    const api = createFakeApi({ accounts: [ANA, newPlayer], signedInAs: ANA.email });
    await openPage(api, "/account");

    await saveUsername("Anabel");

    await expect.element(saved()).toHaveTextContent("Saved");
    await expect.element(headerButton("Anabel")).toBeVisible();

    const second = createFakeApi({ accounts: api.accounts, signedInAs: newPlayer.email });
    await openPage(second, "/username");
    await userEvent.fill(usernameField(), "ana");
    await userEvent.click(page.getByRole("button", { name: "Continue", exact: true }));

    await expectLocation("/");
    await expect.element(headerButton("ana")).toBeVisible();
    expect(second.accounts.map(({ username }) => username)).toEqual(["Anabel", "ana"]);
  });

  it("[account.rename#case] ana saves ANA, and their username is ANA", async () => {
    const api = createFakeApi({ accounts: [{ ...ANA, username: "ana" }], signedInAs: ANA.email });
    await openPage(api, "/account");

    await saveUsername("ANA");

    await expect.element(saved()).toHaveTextContent("Saved");
    await expect.element(headerButton("ANA")).toBeVisible();
    expect(api.accounts[0]?.username).toBe("ANA");
  });

  it(`[account.rename#taken] Bo saving ana shows "${TAKEN}", and Bo is still Bo`, async () => {
    const api = createFakeApi({ accounts: [ANA, BO], signedInAs: BO.email });
    await openPage(api, "/account");

    await saveUsername("ana");

    await expect.element(usernameField()).toHaveAccessibleDescription(TAKEN);
    expect(saved().element().textContent).toBe("");
    await expect.element(headerButton("Bo")).toBeVisible();
    expect(api.accounts[1]?.username).toBe("Bo");
  });

  it('"Saved" goes away when the field is edited again', async () => {
    await openPage(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }), "/account");
    await saveUsername("Anabel");
    await expect.element(saved()).toHaveTextContent("Saved");

    await userEvent.type(usernameField(), "a");

    await expect.element(saved()).toHaveTextContent("");
  });

  it("says the server can't be reached when the request fails", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/account");
    await expect.element(usernameField()).toHaveValue("Ana");
    api.goDown();

    await saveUsername("Anabel");

    await expect.element(main().getByRole("alert")).toHaveTextContent(UNREACHABLE);
    expect(saved().element().textContent).toBe("");
    await expect.element(saveButton()).toBeEnabled();
  });
});
