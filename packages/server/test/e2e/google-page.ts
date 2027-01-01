import type { BrowserContext, Route } from "playwright";
import { type GoogleProfile, googleCode } from "#test/support/fake-google.ts";

const GOOGLE_PAGE = "https://accounts.google.com/o/oauth2/v2/auth**";
const GOOGLE_HOST = /^https?:\/\/([^/]+\.)?(google|googleapis|gstatic)\.com(\/|$)/;

const escaped = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function backToApp(atGoogle: URL, answer: Record<string, string>): string {
  const callback = new URL(atGoogle.searchParams.get("redirect_uri") ?? "");
  for (const [name, value] of Object.entries(answer)) {
    callback.searchParams.set(name, value);
  }
  callback.searchParams.set("state", atGoogle.searchParams.get("state") ?? "");
  return callback.href;
}

function choosePage(atGoogle: URL, profiles: GoogleProfile[]): string {
  const links = [
    ...profiles.map((profile) => ({
      name: profile.email,
      href: backToApp(atGoogle, { code: googleCode(profile) }),
    })),
    { name: "Cancel", href: backToApp(atGoogle, { error: "access_denied" }) },
  ];
  const items = links.map(
    ({ name, href }) => `<li><a href="${escaped(href)}">${escaped(name)}</a></li>`,
  );
  return `<!doctype html><title>Choose an account</title><ul>${items.join("")}</ul>`;
}

/**
 * Answers Google's sign-in page in `context` with a link back to the app for each profile, and "Cancel".
 * Returns the addresses at Google that it didn't answer, which a test expects to stay empty.
 */
export async function fakeGooglePage(
  context: BrowserContext,
  profiles: GoogleProfile[],
): Promise<string[]> {
  const unanswered: string[] = [];
  await context.route(GOOGLE_HOST, (route: Route) => {
    unanswered.push(route.request().url());
    return route.abort();
  });
  await context.route(GOOGLE_PAGE, (route: Route) =>
    route.fulfill({
      contentType: "text/html",
      body: choosePage(new URL(route.request().url()), profiles),
    }),
  );
  return unanswered;
}
