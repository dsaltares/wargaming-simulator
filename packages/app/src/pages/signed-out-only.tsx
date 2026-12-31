import { Navigate, Outlet } from "react-router";
import { useSessionStatus } from "./auth-context.tsx";

// req: account.return
/** Pages for signing in or up: a player who is already signed in goes to `/`. */
export function SignedOutOnly() {
  const status = useSessionStatus();
  return status.kind === "signed-in" ? <Navigate to="/" replace /> : <Outlet />;
}
