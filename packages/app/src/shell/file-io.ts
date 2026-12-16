/** A file the player picked: its name and its text. */
export type PickedFile = { name: string; text: string };

/** The browser's file I/O, injected into `App` so browser tests can pass fakes (design §6). */
export type GameFiles = {
  /** Downloads `text` as a JSON file named `name`. */
  download(text: string, name: string): void;
  /** Opens the file picker for JSON files; null when it is cancelled. */
  pick(): Promise<PickedFile | null>;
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

async function readPicked(input: HTMLInputElement): Promise<PickedFile | null> {
  const file = input.files?.[0];
  return file === undefined ? null : { name: file.name, text: await file.text() };
}

// req: file.load
export function pickTextFile(): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.hidden = true;
    const settle = (picked: Promise<PickedFile | null> | null) => {
      input.remove();
      resolve(picked);
    };
    input.addEventListener("change", () => settle(readPicked(input)), { once: true });
    input.addEventListener("cancel", () => settle(null), { once: true });
    // Safari fires `change` only for an input in the document.
    document.body.append(input);
    input.click();
  });
}

export const BROWSER_FILES: GameFiles = {
  download: downloadText,
  pick: pickTextFile,
  now: () => new Date(),
};
