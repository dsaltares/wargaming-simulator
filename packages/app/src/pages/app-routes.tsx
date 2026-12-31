import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { HomePage } from "./home-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { SignInPage } from "./sign-in-page.tsx";
import { SignedOutOnly } from "./signed-out-only.tsx";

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
      <Route element={<SignedOutOnly />}>
        <Route path="/sign-in" element={<SignInPage />} />
        {/* `/sign-up` gets its page in a later ticket; a signed-in player already goes to `/`. */}
        <Route path="/sign-up" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
