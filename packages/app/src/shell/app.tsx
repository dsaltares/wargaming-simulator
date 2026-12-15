import "../index.css";
import { ThemeProvider } from "../theme/theme-provider.tsx";
import { Toolbar } from "./toolbar.tsx";

// req: shell.toolbar
/** The page: the toolbar on top, and the 3D view filling the rest of the window. */
export function App() {
  return (
    <ThemeProvider>
      <title>Wargaming Simulator</title>
      <div className="flex h-dvh w-full flex-col overflow-hidden">
        <Toolbar />
        <main aria-label="3D view" className="relative min-h-0 flex-1">
          {/* The 3D scene mounts here (scene ticket). */}
        </main>
      </div>
    </ThemeProvider>
  );
}
