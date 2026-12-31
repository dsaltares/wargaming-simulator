import { Navigate, Outlet, useLocation } from "react-router";
import { signInPathFor } from "#/logic/page-access.ts";
import { useSessionStatus } from "./auth-context.tsx";

// req: account.return
/** Pages that need an account: a signed-out visitor signs in, and comes back here. */
export function SignedInOnly() {
  const status = useSessionStatus();
  const { pathname, search } = useLocation();
  switch (status.kind) {
    case "loading":
      return null;
    case "signed-out":
      return <Navigate to={signInPathFor(`${pathname}${search}`)} replace />;
    case "signed-in":
      return <Outlet />;
  }
}
