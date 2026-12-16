import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";

export type GameMenuProps = {
  onNewGame: () => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
};

// req: file.menu
/** The "Game" toolbar menu: "New game", "Save game" and "Load game…", always enabled. */
export function GameMenu({ onNewGame, onSaveGame, onLoadGame }: GameMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Game
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={onNewGame}>New game</DropdownMenuItem>
        <DropdownMenuItem onSelect={onSaveGame}>Save game</DropdownMenuItem>
        <DropdownMenuItem onSelect={onLoadGame}>Load game…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
