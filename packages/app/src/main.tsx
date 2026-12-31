import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { ApiProvider } from "./pages/api-provider.tsx";
import { AppRoutes } from "./pages/app-routes.tsx";
import { createAppAuthClient } from "./pages/auth-client.ts";
import { createAppTrpcClient } from "./pages/trpc-client.ts";
import { ThemeProvider } from "./theme/theme-provider.tsx";
import "./index.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error('index.html has no element with id "root"');
}

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <ApiProvider clients={{ auth: createAppAuthClient(), trpc: createAppTrpcClient() }}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ApiProvider>
    </ThemeProvider>
  </StrictMode>,
);
