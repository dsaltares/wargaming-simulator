import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { type SignedInUser, useSessionStatus } from "./auth-context.tsx";
import { useSignOut } from "./use-sign-out.ts";

function SignedOutLinks() {
  return (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link to="/sign-in">Sign in</Link>
      </Button>
      <Button asChild size="sm">
        <Link to="/sign-up">Sign up</Link>
      </Button>
    </>
  );
}

function AccountMenu({ user }: { user: SignedInUser }) {
  const signOut = useSignOut();
  const { username } = user;
  if (username === null || username === undefined) {
    return (
      <Button variant="ghost" size="sm" onClick={() => void signOut()}>
        Sign out
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          {username}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to="/account">Account</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SessionActions() {
  const status = useSessionStatus();
  switch (status.kind) {
    case "loading":
      return null;
    case "signed-out":
      return <SignedOutLinks />;
    case "signed-in":
      return <AccountMenu user={status.user} />;
  }
}

// req: page.header
export function PageHeader() {
  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link to="/" className="font-semibold">
        Wargaming Simulator
      </Link>
      <nav aria-label="Account" className="flex min-h-8 items-center gap-2">
        <SessionActions />
      </nav>
    </header>
  );
}
