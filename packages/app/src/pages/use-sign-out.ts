import { useNavigate } from "react-router";
import { useAuthClient } from "./auth-context.tsx";

// req: account.sign-out
/** Ends this browser's session and opens `/`. Unreached, the server keeps the player signed in. */
export function useSignOut(): () => Promise<void> {
  const client = useAuthClient();
  const navigate = useNavigate();
  return async () => {
    try {
      await client.signOut();
    } catch {
      // The session didn't end, so the header goes on showing the player.
    }
    await navigate("/");
  };
}
