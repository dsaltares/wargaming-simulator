import { Button } from "../components/ui/button.tsx";
import { ThemeMenu } from "./theme-menu.tsx";

type ToolbarProps = {
  /** Wired by the camera input edge; until then the button does nothing. */
  onResetView?: () => void;
};

// req: shell.toolbar
/** The fixed 48 px bar across the top: app-wide controls at its right end. */
export function Toolbar({ onResetView }: ToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="App toolbar"
      className="flex h-12 shrink-0 items-center justify-end gap-1 border-b bg-background px-2"
    >
      <Button variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
      <ThemeMenu />
    </div>
  );
}
