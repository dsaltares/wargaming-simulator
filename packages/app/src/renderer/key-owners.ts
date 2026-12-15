// req: camera.key-pan, rotate.keys
/** Inside these, keys belong to the menu or the control (a Radix menu is `role="menu"`). */
const KEY_OWNERS = '[role="menu"], [role="menubar"], [role="listbox"], input, textarea, select';
const OPEN_MENU_OR_DIALOG = '[role="menu"][data-state="open"], [role="dialog"][data-state="open"]';

// req: camera.key-pan, select.click, rotate.keys
/** Whether a key press belongs to an open menu or dialog, or a form control, not the view. */
export function keyBelongsElsewhere(event: KeyboardEvent): boolean {
  const target = event.target;
  if (target instanceof Element && target.closest(KEY_OWNERS) !== null) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  return document.querySelector(OPEN_MENU_OR_DIALOG) !== null;
}
