import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { PageLayout } from "./page-layout.tsx";

// req: page.home
export function HomePage() {
  return (
    <PageLayout>
      <h1 className="text-3xl font-semibold">Wargaming Simulator</h1>
      <p className="max-w-md text-muted-foreground">
        A tabletop for miniature wargames: set up the table, move your troops and roll the dice.
      </p>
      <Button asChild size="lg">
        <Link to="/play">Play solo</Link>
      </Button>
    </PageLayout>
  );
}
