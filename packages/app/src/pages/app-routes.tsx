import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { AccountPage } from "./account-page.tsx";
import { ForgotPasswordPage } from "./forgot-password-page.tsx";
import { GamePage } from "./game-page.tsx";
import { GamesPage } from "./games-page.tsx";
import { HomePage } from "./home-page.tsx";
import { NewGamePage } from "./new-game-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { OpeningTable } from "./opening-table.tsx";
import { PastGamesPage } from "./past-games-page.tsx";
import { PrivacyPage } from "./privacy-page.tsx";
import { ResetPasswordPage } from "./reset-password-page.tsx";
import { SignInPage } from "./sign-in-page.tsx";
import { SignUpPage } from "./sign-up-page.tsx";
import { SignedInOnly } from "./signed-in-only.tsx";
import { SignedOutOnly } from "./signed-out-only.tsx";
import { FailedConfirmation, UsernamePage } from "./username-page.tsx";
import { UsernameRequired } from "./username-required.tsx";

// req: page.home
// The table's page, and Three.js with it, loads only when /play is opened.
const PlayPage = lazy(() => import("./play-page.tsx"));
// req: online.open
// A shared table's page, with Three.js and the WebSocket client, loads only when it is opened.
const SharedTablePage = lazy(() => import("./shared-table-page.tsx"));

// req: page.addresses
// req: account.username-choose
// req: account.page
// req: lobby.access
// req: lobby.game-page
// req: lobby.create
// req: past.list
export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/play"
        element={
          <Suspense fallback={null}>
            <PlayPage />
          </Suspense>
        }
      />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/username" element={<FailedConfirmation />}>
        <Route element={<SignedInOnly />}>
          <Route index element={<UsernamePage />} />
        </Route>
      </Route>
      <Route element={<UsernameRequired />}>
        <Route path="/" element={<HomePage />} />
        <Route element={<SignedOutOnly />}>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
        </Route>
        <Route element={<SignedInOnly />}>
          <Route path="/account" element={<AccountPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/games/new" element={<NewGamePage />} />
          <Route path="/games/past" element={<PastGamesPage />} />
          <Route path="/games/:id" element={<GamePage />} />
          <Route
            path="/games/:id/table"
            element={
              <Suspense fallback={<OpeningTable />}>
                <SharedTablePage />
              </Suspense>
            }
          />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
