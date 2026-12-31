import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { ForgotPasswordPage } from "./forgot-password-page.tsx";
import { HomePage } from "./home-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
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

// req: page.addresses
// req: account.username-choose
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
          {/* The account page comes later; its address already needs an account and a username. */}
          <Route path="/account" element={<NotFoundPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
