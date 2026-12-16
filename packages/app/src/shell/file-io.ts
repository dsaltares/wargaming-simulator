/** The browser's file I/O, injected into `App` so browser tests can pass fakes (design §6). */
export type GameFiles = {
  /** Downloads `text` as a JSON file named `name`. */
  download(text: string, name: string): void;
  /** The current local time, which names saved files. */
  now(): Date;
};

// req: file.save
export function downloadText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export const BROWSER_FILES: GameFiles = { download: downloadText, now: () => new Date() };
