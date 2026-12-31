/** Who is signed in, as far as the page knows. */
export type SessionStatus<User> =
  { kind: "loading" } | { kind: "signed-out" } | { kind: "signed-in"; user: User };

/** The session as the auth client's `useSession` holds it. */
export type SessionQuery<User> = {
  data: { user: User } | null;
  error: unknown;
  isPending: boolean;
};

// req: page.header
// req: page.home
/** A session that failed to load counts as signed out; one still loading is neither. */
export function sessionStatus<User>({
  data,
  error,
  isPending,
}: SessionQuery<User>): SessionStatus<User> {
  if (error !== null && error !== undefined) {
    return { kind: "signed-out" };
  }
  if (isPending) {
    return { kind: "loading" };
  }
  return data === null ? { kind: "signed-out" } : { kind: "signed-in", user: data.user };
}
