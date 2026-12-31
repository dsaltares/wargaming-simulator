import type { BrowserContext, Page } from "playwright";

export type Leaks = { listeners: number; liveContexts: number };

declare global {
  // Set by `watchLeaks`'s init script, read inside `page.evaluate` callbacks.
  var __leaks: (() => Leaks) | undefined;
}

// Plain JavaScript: it runs in the page before the app, which these Node types don't describe.
const WATCH = `(() => {
  const live = [];
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const watched = (target) => target === window || target === document;
  const captureOf = (options) =>
    typeof options === "boolean" ? options : Boolean(options && options.capture);
  const indexOf = (target, type, listener, options) =>
    live.findIndex((entry) =>
      entry.target === target && entry.type === type && entry.listener === listener &&
      entry.capture === captureOf(options));
  const forget = (target, type, listener, options) => {
    const index = indexOf(target, type, listener, options);
    if (index !== -1) live.splice(index, 1);
  };
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    const once = typeof options === "object" && options !== null && options.once;
    if (watched(this) && listener && !once && indexOf(this, type, listener, options) === -1) {
      live.push({ target: this, type, listener, capture: captureOf(options) });
      const signal = typeof options === "object" && options !== null ? options.signal : undefined;
      if (signal) signal.addEventListener("abort", () => forget(this, type, listener, options));
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    if (watched(this)) forget(this, type, listener, options);
    return remove.call(this, type, listener, options);
  };
  const contexts = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const context = getContext.apply(this, args);
    if (context && String(args[0]).startsWith("webgl") && !contexts.includes(context)) {
      contexts.push(context);
    }
    return context;
  };
  globalThis.__leaks = () => ({
    listeners: live.length,
    liveContexts: contexts.filter((context) => !context.isContextLost()).length,
  });
})();`;

/** Counts the listeners on window and document, and the WebGL contexts not lost, in every page. */
export async function watchLeaks(context: BrowserContext): Promise<void> {
  await context.addInitScript({ content: WATCH });
}

export async function readLeaks(page: Page): Promise<Leaks> {
  const leaks = await page.evaluate(() => globalThis.__leaks?.());
  if (leaks === undefined) {
    throw new Error("The page was opened before watchLeaks");
  }
  return leaks;
}
