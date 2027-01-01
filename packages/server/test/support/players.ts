import { Browser } from "./browser.ts";
import { linkIn } from "./emails.ts";
import type { TestApp } from "./test-app.ts";

export const PASSWORD = "correct horse battery";

/** A browser that has just confirmed `email`, so it is signed in without a username. */
export async function confirmedBrowser(running: TestApp, email: string): Promise<Browser> {
  const browser = new Browser(running.url, running.publicUrl);
  await browser.signUp(email, PASSWORD);
  await running.settled();
  await browser.open(linkIn(running.emails.at(-1), running.publicUrl));
  return browser;
}

/** A browser signed in to a new account with `username`. */
export async function playerBrowser(
  running: TestApp,
  email: string,
  username: string,
): Promise<Browser> {
  const browser = await confirmedBrowser(running, email);
  const response = await browser.setUsername(username);
  if (response.status !== 200) {
    throw new Error(`Cannot choose the username ${username}: ${response.status}`);
  }
  return browser;
}

/** A browser of another site's page, carrying `browser`'s cookies, as a forged request would. */
export function foreignPageOf(running: TestApp, browser: Browser): Browser {
  const evil = new Browser(running.url, "https://evil.test");
  for (const [name, cookie] of browser.cookies) {
    evil.cookies.set(name, cookie);
  }
  return evil;
}
