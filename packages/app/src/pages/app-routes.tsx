import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { HomePage } from "./home-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";

// req: page.home
// The table's page, and Three.js with it, loads only when /play is opened.
const PlayPage = lazy(() => import("./play-page.tsx"));

// req: page.addresses
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route
        path="/play"
        element={
          <Suspense fallback={null}>
            <PlayPage />
          </Suspense>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
