import { WRONG_USERNAME_MESSAGE } from "@wargaming/core/model/username.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, type FakeApi } from "./fake-api.ts";
import { ANA, expectLocation, header, locationState, openPage } from "./pages-helpers.tsx";

const DELETED = "Your account was deleted";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";

const dialog = () => page.getByRole("dialog");
const usernameField = () => dialog().getByLabelText("Username", { exact: true });
const deleteButton = () => dialog().getByRole("button", { name: "Delete account", exact: true });
const openButton = () => page.getByRole("button", { name: "Delete account…", exact: true });

async function openDialog(api: FakeApi): Promise<void> {
  await openPage(api, "/account");
  await userEvent.click(openButton());
  await expect.element(dialog()).toBeVisible();
}

describe("the deletion dialog", () => {
  it("[account.delete] says deleting is immediate and can't be undone, and asks for the username", async () => {
    await openDialog(createFakeApi({ accounts: [ANA], signedInAs: ANA.email }));

    expect(dialog().element().textContent).toContain("immediate and can't be undone");
    await expect.element(usernameField()).toHaveValue("");
    await expect.element(deleteButton()).toBeDisabled();
  });

  it("[account.delete#confirm] Delete account is disabled at ana and enabled at Ana; deleting shows / signed out with Your account was deleted", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openDialog(api);

    await userEvent.fill(usernameField(), "ana");
    await expect.element(deleteButton()).toBeDisabled();
    await userEvent.fill(usernameField(), "Ana");
    await expect.element(deleteButton()).toBeEnabled();
    await userEvent.click(deleteButton());

    await expectLocation("/");
    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(DELETED);
    await expect.element(header().getByRole("link", { name: "Sign in" })).toBeVisible();
    expect(api.accounts).toEqual([]);
    expect(api.signedInAs()).toBeNull();
  });

  it("[account.delete#cancel] typing Ana and choosing Cancel keeps the account, signed in", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openDialog(api);

    await userEvent.fill(usernameField(), "Ana");
    await userEvent.click(dialog().getByRole("button", { name: "Cancel", exact: true }));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expectLocation("/account");
    expect(api.requests).not.toContain("POST /api/trpc/account.delete");
    expect(api.accounts).toHaveLength(1);
    expect(api.signedInAs()).toBe(ANA.email);
  });

  it("can be used with the keyboard alone, and Escape closes it", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/account");
    openButton().element().focus();

    await userEvent.keyboard("{Enter}");
    await expect.element(usernameField()).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    await expect.element(usernameField()).toHaveFocus();
    await userEvent.keyboard("Ana{Enter}");

    await expectLocation("/");
    expect(api.accounts).toEqual([]);
  });

  it("[account.delete] a failed deletion leaves the account whole and shows a message in the dialog", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openDialog(api);
    api.goDown();

    await userEvent.fill(usernameField(), "Ana");
    await userEvent.click(deleteButton());

    await expect.element(dialog().getByRole("alert")).toHaveTextContent(UNREACHABLE);
    await expectLocation("/account");
    expect(api.accounts).toHaveLength(1);
  });

  it("[account.delete] a deletion the server refuses, after a rename in another browser, shows its message in the dialog", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openDialog(api);
    api.accounts.splice(0, 1, { ...ANA, username: "Anabel" });

    await userEvent.fill(usernameField(), "Ana");
    await userEvent.click(deleteButton());

    await expect.element(dialog().getByRole("alert")).toHaveTextContent(WRONG_USERNAME_MESSAGE);
    expect(api.accounts).toHaveLength(1);
  });
});

describe("Your account was deleted", () => {
  it("[account.delete] shows once: the history entry forgets it, so a reload of / shows nothing", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openDialog(api);
    await userEvent.fill(usernameField(), "Ana");
    await userEvent.click(deleteButton());

    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(DELETED);
    await expect.poll(locationState).toBe("none");

    await openPage(api, "/");
    await expect.element(page.getByRole("link", { name: "Play solo" })).toBeVisible();
    expect(document.body.textContent).not.toContain(DELETED);
  });
});
