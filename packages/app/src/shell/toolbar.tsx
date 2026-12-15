import type { Base } from "@wargaming/core/model/base.ts";
import { Button } from "../components/ui/button.tsx";
import { AddStandMenu } from "./add-stand-menu.tsx";
import { ThemeMenu } from "./theme-menu.tsx";

type ToolbarProps = {
  /** Returns the camera to the initial overview. */
  onResetView: () => void;
  /** Adds a stand with the base; false when the table has no room for it. */
  onAddStand: (base: Base) => boolean;
  /** Whether any stand is selected: "Delete" is disabled otherwise. */
  canDelete: boolean;
  /** Deletes every selected stand. */
  onDelete: () => void;
};

// req: shell.toolbar, camera.reset, add.menu, delete.selected
/** The fixed 48 px bar across the top: stand tools at its left end, app-wide controls at its right. */
export function Toolbar({ onResetView, onAddStand, canDelete, onDelete }: ToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="App toolbar"
      className="flex h-12 shrink-0 items-center gap-1 border-b bg-background px-2"
    >
      <AddStandMenu onAdd={onAddStand} />
      <Button variant="ghost" size="sm" disabled={!canDelete} onClick={onDelete}>
        Delete
      </Button>
      <div className="flex-1" />
      <Button variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
      <ThemeMenu />
    </div>
  );
}
