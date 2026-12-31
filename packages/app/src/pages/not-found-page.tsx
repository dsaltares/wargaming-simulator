import { Link } from "react-router";
import { PageLayout } from "./page-layout.tsx";

// req: page.addresses
export function NotFoundPage() {
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link to="/" className="underline underline-offset-4">
        Go to the home page
      </Link>
    </PageLayout>
  );
}
