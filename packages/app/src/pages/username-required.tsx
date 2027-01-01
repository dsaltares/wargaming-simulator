import { Navigate, Outlet, useLocation } from "react-router";
import { needsUsername, usernamePathFor } from "#/logic/page-access.ts";
import { useSessionStatus } from "./auth-context.tsx";

// req: account.username-choose
/** Every page but `/play`, `/privacy` and the password pages: a player without a username chooses one first. */
export function UsernameRequired() {
  const status = useSessionStatus();
  const { pathname, search } = useLocation();
  return needsUsername(status) ? (
    <Navigate to={usernamePathFor(`${pathname}${search}`)} replace />
  ) : (
    <Outlet />
  );
}
