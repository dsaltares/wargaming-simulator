export type Remove = () => void;

export function listen<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (event: HTMLElementEventMap[K]) => void,
): Remove {
  target.addEventListener(type, handler);
  return () => target.removeEventListener(type, handler);
}

export function listenOnWindow<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
): Remove {
  window.addEventListener(type, handler);
  return () => window.removeEventListener(type, handler);
}
