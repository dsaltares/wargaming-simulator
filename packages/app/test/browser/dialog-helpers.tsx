import { type ReactElement, useState } from "react";
import { render } from "vitest-browser-react";
import "#/index.css";

type OpenProps = { open: boolean; onOpenChange: (open: boolean) => void };

function Opened({ dialog }: { dialog: (props: OpenProps) => ReactElement }) {
  const [open, setOpen] = useState(true);
  return dialog({ open, onOpenChange: setOpen });
}

/** Shows a dialog alone, open and styled, until it closes itself: no toolbar, no 3D view. */
export async function renderDialog(dialog: (props: OpenProps) => ReactElement): Promise<void> {
  await render(<Opened dialog={dialog} />);
}
