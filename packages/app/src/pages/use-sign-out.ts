import { useNavigate } from "react-router";
import { useAuthClient } from "./auth-context.tsx";
import { authRequest } from "./use-request.ts";

/** What the home page is told when it is opened after signing out: the session changed. */
const SIGNED_OUT_STATE = { signedOut: true } as const;

// req: account.sign-out
/**
 * Ends this browser's session and opens `/`. Unreached, the server keeps the player signed in.
 * The session is read again only on `/`: read on a page that needs an account, it would send the
 * player to `/sign-in` before `/` is shown. The home page reads it for any history state.
 */
export function useSignOut(): () => Promise<void> {
  const client = useAuthClient();
  const navigate = useNavigate();
  return async () => {
    const failure = await authRequest(() =>
      client.signOut({ fetchOptions: { disableSignal: true } }),
    );
    // A session that didn't end isn't read again, so the header goes on showing the player.
    await navigate("/", failure === null ? { state: SIGNED_OUT_STATE } : {});
  };
}
