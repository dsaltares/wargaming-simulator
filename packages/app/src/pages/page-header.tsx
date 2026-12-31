import { Link } from "react-router";

// req: page.header
export function PageHeader() {
  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link to="/" className="font-semibold">
        Wargaming Simulator
      </Link>
    </header>
  );
}
