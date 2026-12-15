// Vendored from shadcn/ui (new-york), adapted to the repository's lint rules and theme provider.
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useTheme } from "../../theme/theme-provider.tsx";

const POPOVER_COLOURS = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
} as CSSProperties;

export function Toaster(props: ToasterProps) {
  const { theme } = useTheme();
  return <Sonner theme={theme} className="toaster group" style={POPOVER_COLOURS} {...props} />;
}
