import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AppRoutes } from "./pages/app-routes.tsx";
import { createAppAuthClient } from "./pages/auth-client.ts";
import { AuthClientProvider } from "./pages/auth-context.tsx";
import { ThemeProvider } from "./theme/theme-provider.tsx";
import "./index.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error('index.html has no element with id "root"');
}

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <AuthClientProvider client={createAppAuthClient()}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
