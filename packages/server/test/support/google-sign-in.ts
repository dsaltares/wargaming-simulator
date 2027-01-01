import { decodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";
import type { Browser } from "./browser.ts";
import { type GoogleAnswer, googleCode } from "./fake-google.ts";

const StartedSchema = z.object({ url: z.string(), redirect: z.literal(true) });

export type GoogleStart = { callbackURL: string; errorCallbackURL: string };

const SIGN_IN: GoogleStart = { callbackURL: "/", errorCallbackURL: "/sign-in" };
const CONNECT: GoogleStart = { callbackURL: "/account", errorCallbackURL: "/account" };
/** What the pages send from `/sign-in?next=%2Faccount`. */
export const SIGN_IN_FROM_ACCOUNT: GoogleStart = {
  callbackURL: "/account",
  errorCallbackURL: "/sign-in?next=%2Faccount",
};

/** The request "Continue with Google" sends. */
export function postGoogleSignIn(
  browser: Browser,
  start: GoogleStart = SIGN_IN,
): Promise<Response> {
  return browser.post("/api/auth/sign-in/social", { provider: "google", ...start });
}

/** The request "Connect Google" on `/account` sends. */
export function postGoogleConnect(
  browser: Browser,
  start: GoogleStart = CONNECT,
): Promise<Response> {
  return browser.post("/api/auth/link-social", { provider: "google", ...start });
}

/** "Continue with Google": the address at Google the page opens. */
export function startGoogleSignIn(browser: Browser, start: GoogleStart = SIGN_IN): Promise<URL> {
  return started(postGoogleSignIn(browser, start));
}

/** "Connect Google" on `/account`: the address at Google the page opens. */
export function startGoogleConnect(browser: Browser, start: GoogleStart = CONNECT): Promise<URL> {
  return started(postGoogleConnect(browser, start));
}

/** Comes back from `atGoogle` with a code Google answers with `answer`; returns where the app sends the browser. */
export async function comeBackFromGoogle(
  browser: Browser,
  atGoogle: URL,
  answer: GoogleAnswer,
): Promise<string> {
  const callback = new URL(atGoogle.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("code", googleCode(answer));
  callback.searchParams.set("state", atGoogle.searchParams.get("state") ?? "");
  const response = await browser.fetch(`${callback.pathname}${callback.search}`);
  return response.headers.get("location") ?? `no redirect: ${response.status}`;
}

/** "Cancel" on Google's page: Google comes back with `error=access_denied`; returns where the app sends the browser. */
export async function cancelAtGoogle(browser: Browser, atGoogle: URL): Promise<string> {
  const callback = new URL(atGoogle.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("error", "access_denied");
  callback.searchParams.set("state", atGoogle.searchParams.get("state") ?? "");
  const response = await browser.fetch(`${callback.pathname}${callback.search}`);
  return response.headers.get("location") ?? `no redirect: ${response.status}`;
}

async function started(answer: Promise<Response>): Promise<URL> {
  const response = await answer;
  const body = decodeJson(StartedSchema, await response.text());
  if (!body.ok) {
    throw new Error(`Google sign-in didn't start: ${response.status} ${body.error.message}`);
  }
  return new URL(body.value.url);
}
