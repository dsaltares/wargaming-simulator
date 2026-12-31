import { Navigate, Outlet } from "react-router";
import { needsUsername, USERNAME_PATH } from "#/logic/page-access.ts";
import { useSessionStatus } from "./auth-context.tsx";

// req: account.username-choose
/** Every page but `/play`, `/privacy` and the password pages: a player without a username chooses one first. */
export function UsernameRequired() {
  const status = useSessionStatus();
  return needsUsername(status) ? <Navigate to={USERNAME_PATH} replace /> : <Outlet />;
}
