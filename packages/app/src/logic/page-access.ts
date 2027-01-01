import type { SessionStatus } from "./session-status.ts";

/** The signed-in player as far as page access cares. */
export type PlayerWithUsername = { username?: string | null | undefined };

export const USERNAME_PATH = "/username";

// req: account.username-choose
export function hasUsername(user: PlayerWithUsername): boolean {
  return user.username !== null && user.username !== undefined;
}

// req: account.username-choose
/** A signed-in player without a username is sent to choose one. */
export function needsUsername(status: SessionStatus<PlayerWithUsername>): boolean {
  return status.kind === "signed-in" && !hasUsername(status.user);
}

// req: account.username-choose
/** `/username`, going on to `path` once chosen; from `/` it needs no `next`. */
export function usernamePathFor(path: string): string {
  return path === "/" ? USERNAME_PATH : `${USERNAME_PATH}?${new URLSearchParams({ next: path })}`;
}

// req: account.return
/** `/sign-in`, returning to `path` once signed in. */
export function signInPathFor(path: string): string {
  return `/sign-in?${new URLSearchParams({ next: path })}`;
}
