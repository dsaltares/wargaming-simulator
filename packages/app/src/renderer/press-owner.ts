// req: camera.orbit, camera.drag-pan
/** A left press that belongs to the stands, pieces and tools: not Ctrl's orbit, nor Space's pan. */
export function isLeftPress(event: MouseEvent, spaceHeld: () => boolean): boolean {
  return event.button === 0 && !event.ctrlKey && !spaceHeld();
}
