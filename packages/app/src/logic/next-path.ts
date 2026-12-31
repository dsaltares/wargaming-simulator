const APP_ORIGIN = "https://app.invalid";

// req: account.return
/** Where signing in leads: `next` when it is a path of this app, `/` otherwise. */
export function nextPathOf(next: string | null): string {
  if (next === null || !next.startsWith("/")) {
    return "/";
  }
  // URL parsing reads `/\host` and `//host` as another site, as browsers do.
  const url = URL.parse(next, APP_ORIGIN);
  if (url === null || url.origin !== APP_ORIGIN) {
    return "/";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
