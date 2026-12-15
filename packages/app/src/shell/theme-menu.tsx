import { Button } from "../components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { type ThemeChoice, ThemeChoiceSchema } from "../theme/theme-choice.ts";
import { useTheme } from "../theme/theme-provider.tsx";

const LABELS: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", system: "System" };

// req: theme.choice
/** The "Theme" menu: Light, Dark or System, with the current choice marked. */
export function ThemeMenu() {
  const { choice, setChoice } = useTheme();
  const onValueChange = (value: string) => {
    const parsed = ThemeChoiceSchema.safeParse(value);
    if (parsed.success) {
      setChoice(parsed.data);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Theme
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={choice} onValueChange={onValueChange}>
          {ThemeChoiceSchema.options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
