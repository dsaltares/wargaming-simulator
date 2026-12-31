import { readFileSync } from "node:fs";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { lastLinkIn } from "#test/support/emails.ts";
import { openSession, type Session, tableFramed } from "./browser.ts";

const EMAIL = "e2e-player@example.com";
const PASSWORD = "first-password-1";
const NEW_PASSWORD = "second-password-2";
const FLOW_TIMEOUT_MS = 90_000;
const EMAIL_TIMEOUT_MS = 10_000;

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const header = (page: Page) => page.getByRole("banner");

/** Waits until the server has printed an email to EMAIL with this subject, and returns its link. */
async function linkInEmail(subject: string, printedBefore: number): Promise<string> {
  const baseUrl = inject("baseUrl");
  return await vi.waitFor(
    () => {
      const printed = readFileSync(inject("serverOutputFile"), "utf8").slice(printedBefore);
      const start = printed.lastIndexOf(`Email to ${EMAIL}\nSubject: ${subject}`);
      if (start === -1) {
        throw new Error(`No email "${subject}" to ${EMAIL} yet`);
      }
      return lastLinkIn(printed.slice(start), baseUrl);
    },
    { timeout: EMAIL_TIMEOUT_MS },
  );
}

const printedSoFar = () => readFileSync(inject("serverOutputFile"), "utf8").length;

async function fillNewPassword(page: Page, label: string, password: string): Promise<void> {
  await page.getByLabel(label, { exact: true }).fill(password);
  await page.getByLabel("Repeat password", { exact: true }).fill(password);
}

async function signUpAndConfirm(page: Page): Promise<void> {
  await page.goto(`${inject("baseUrl")}/sign-up`);
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await fillNewPassword(page, "Password", PASSWORD);
  const before = printedSoFar();
  await button(page, "Create account").click();
  await heading(page, "Check your email").waitFor();
  await page.goto(await linkInEmail("Confirm your email address", before));
  await heading(page, "Choose a username").waitFor();
}

async function chooseUsername(page: Page, username: string): Promise<void> {
  await page.getByLabel("Username", { exact: true }).fill(username);
  await button(page, "Continue").click();
  await header(page).getByRole("button", { name: username, exact: true }).waitFor();
}

async function openAccount(page: Page, username: string): Promise<void> {
  await header(page).getByRole("button", { name: username, exact: true }).click();
  await page.getByRole("menuitem", { name: "Account", exact: true }).click();
  await heading(page, "Account").waitFor();
}

async function rename(page: Page, username: string): Promise<void> {
  await page.getByLabel("Username", { exact: true }).fill(username);
  await button(page, "Save").click();
  await page.getByRole("status").getByText("Saved", { exact: true }).waitFor();
  await header(page).getByRole("button", { name: username, exact: true }).waitFor();
}

async function resetPassword(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Change password", exact: true }).click();
  await heading(page, "Forgot your password?").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  const before = printedSoFar();
  await button(page, "Email me a link").click();
  await page.goto(await linkInEmail("Reset your password", before));
  await heading(page, "Choose a new password").waitFor();
  await fillNewPassword(page, "New password", NEW_PASSWORD);
  await button(page, "Set password").click();
  await heading(page, "Sign in").waitFor();
}

async function signIn(page: Page, password: string): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button(page, "Sign in").click();
  await heading(page, "Wargaming Simulator").waitFor();
}

/** Opens every page a signed-in player can reach, each by its address. */
async function openEveryPage(page: Page, username: string): Promise<void> {
  const baseUrl = inject("baseUrl");
  const pages: [path: string, heading: string][] = [
    ["/", "Wargaming Simulator"],
    ["/account", "Account"],
    ["/privacy", "Privacy"],
    ["/forgot-password", "Forgot your password?"],
    ["/reset-password", "Choose a new password"],
    ["/nope", "Page not found"],
  ];
  for (const [path, name] of pages) {
    await page.goto(`${baseUrl}${path}`);
    await heading(page, name).waitFor();
    await header(page).getByRole("button", { name: username, exact: true }).waitFor();
  }
  await page.goto(`${baseUrl}/play?lighting=basic`);
  await tableFramed(page);
}

async function deleteAccount(page: Page, username: string): Promise<void> {
  await button(page, "Delete account…").click();
  const dialog = page.getByRole("dialog", { name: "Delete account" });
  await dialog.getByLabel("Username", { exact: true }).fill(username);
  await dialog.getByRole("button", { name: "Delete account", exact: true }).click();
  await page.getByText("Your account was deleted").waitFor();
  await header(page).getByRole("link", { name: "Sign in", exact: true }).waitFor();
}

describe("an account from sign-up to deletion", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it(
    "[page.privacy#cookie] sign up, confirm, choose a username, rename, reset the password, sign in, open every page with only the session's cookie, and delete the account",
    async () => {
      const { context, page, errors } = session;
      await signUpAndConfirm(page);
      await chooseUsername(page, "E2ePlayer");
      await openAccount(page, "E2ePlayer");
      await rename(page, "E2eRenamed");
      await resetPassword(page);
      await signIn(page, NEW_PASSWORD);
      await openEveryPage(page, "E2eRenamed");

      const cookies = await context.cookies();
      expect(cookies.map(({ name }) => name)).toEqual(["better-auth.session_token"]);
      expect(cookies[0]?.httpOnly).toBe(true);
      expect(await page.evaluate("document.cookie")).toBe("");

      await page.goto(`${inject("baseUrl")}/`);
      await openAccount(page, "E2eRenamed");
      await deleteAccount(page, "E2eRenamed");
      expect(await context.cookies()).toEqual([]);
      expect(errors).toEqual([]);
    },
    FLOW_TIMEOUT_MS,
  );
});
