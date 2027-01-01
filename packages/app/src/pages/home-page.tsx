import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { homeNoticeOf } from "#/logic/delete-account-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { PageLayout } from "./page-layout.tsx";

// req: account.delete
/**
 * The notice this history entry brought, shown once: the entry forgets it, so a reload shows nothing.
 * The session it came from has ended, so the header is told.
 */
function useOneTimeNotice(): string | null {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { refetch } = useAuthClient().useSession();
  const [notice] = useState(() => homeNoticeOf(state));
  useEffect(() => {
    if (state !== null) {
      void navigate(".", { replace: true, state: null });
      void refetch();
    }
  }, [state, navigate, refetch]);
  return notice;
}

// req: page.home
// req: page.play-online
export function HomePage() {
  const notice = useOneTimeNotice();
  return (
    <PageLayout>
      {notice !== null && <p role="status">{notice}</p>}
      <h1 className="text-3xl font-semibold">Wargaming Simulator</h1>
      <p className="max-w-md text-muted-foreground">
        A tabletop for miniature wargames: set up the table, move your troops and roll the dice.
      </p>
      <Button asChild size="lg">
        <Link to="/play">Play solo</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link to="/games">Play online</Link>
      </Button>
    </PageLayout>
  );
}
