import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";

export type SelectMenuProps = {
  /** Whether there is something to select: a unit, or a piece in terrain mode. */
  canSelectAll: boolean;
  /** Whether anything is selected: "Deselect all" is disabled otherwise. */
  hasSelection: boolean;
  /** Whether the platform is macOS, which reads Cmd for Ctrl. */
  mac: boolean;
  onSelectAll: () => void;
  onDeselectAll: () => void;
};

// req: select.menu, terrain-select.all
/** The "Select" toolbar menu: "Select all" and "Deselect all", in measure mode too. */
export function SelectMenu({
  canSelectAll,
  hasSelection,
  mac,
  onSelectAll,
  onDeselectAll,
}: SelectMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Select
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem disabled={!canSelectAll} onSelect={onSelectAll}>
          Select all
          <DropdownMenuShortcut>{mac ? "⌘A" : "Ctrl+A"}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!hasSelection} onSelect={onDeselectAll}>
          Deselect all
          <DropdownMenuShortcut>Esc</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
