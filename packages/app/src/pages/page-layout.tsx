import type { ReactNode } from "react";
import { PageHeader } from "./page-header.tsx";

// req: page.addresses, page.header
export function PageLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <title>Wargaming Simulator</title>
      <PageHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        {children}
      </main>
    </div>
  );
}
