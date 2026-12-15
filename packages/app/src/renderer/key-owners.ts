// req: camera.key-pan
/** Inside these, keys belong to the menu or the control (a Radix menu is `role="menu"`). */
const KEY_OWNERS = '[role="menu"], [role="menubar"], [role="listbox"], input, textarea, select';
const OPEN_MENU = '[role="menu"][data-state="open"]';

// req: camera.key-pan, select.click
/** Whether a key press belongs to an open menu or a form control rather than the view. */
export function keyBelongsElsewhere(event: KeyboardEvent): boolean {
  const target = event.target;
  if (target instanceof Element && target.closest(KEY_OWNERS) !== null) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  return document.querySelector(OPEN_MENU) !== null;
}
