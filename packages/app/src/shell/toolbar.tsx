import type { Base } from "@wargaming/core/model/base.ts";
import { Button } from "../components/ui/button.tsx";
import type { Tool } from "../logic/measure.ts";
import type { UnitsStore } from "../renderer/units-store.ts";
import { AddStandMenu } from "./add-stand-menu.tsx";
import { ThemeMenu } from "./theme-menu.tsx";
import { UnitsMenu } from "./units-menu.tsx";

type ToolbarProps = {
  /** Returns the camera to the initial overview. */
  onResetView: () => void;
  /** Adds a stand with the base; false when the table has no room for it. */
  onAddStand: (base: Base) => boolean;
  /** Whether any stand is selected outside measure mode: "Delete" is disabled otherwise. */
  canDelete: boolean;
  /** Deletes every selected stand. */
  onDelete: () => void;
  /** The current measure tool, or null with measure mode off. */
  tool: Tool | null;
  /** Turns measure mode on with the tool, switches to it, or turns it off if it is current. */
  onToggleTool: (tool: Tool) => void;
  /** The units distances are shown in. */
  units: UnitsStore;
};

const TOOL_BUTTONS: readonly { tool: Tool; label: string }[] = [
  { tool: "ruler", label: "Ruler" },
  { tool: "range", label: "Range" },
];

// req: shell.toolbar, camera.reset, add.menu, delete.selected, measure.mode, measure.units
/** The fixed 48 px bar across the top: stand and measure tools at its left end, app-wide controls at its right. */
export function Toolbar(props: ToolbarProps) {
  const { onResetView, onAddStand, canDelete, onDelete, tool, onToggleTool, units } = props;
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
      {TOOL_BUTTONS.map((button) => (
        <Button
          key={button.tool}
          variant="ghost"
          size="sm"
          aria-pressed={tool === button.tool}
          onClick={() => onToggleTool(button.tool)}
        >
          {button.label}
        </Button>
      ))}
      <div className="flex-1" />
      <Button variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
      <UnitsMenu units={units} />
      <ThemeMenu />
    </div>
  );
}
