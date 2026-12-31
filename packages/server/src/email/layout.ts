// req: email.content
/** A paragraph, or a link shown both as a button and in full. */
export type Block =
  { kind: "paragraph"; text: string } | { kind: "link"; label: string; url: string };

export type EmailContent = { subject: string; html: string; text: string };

export const IGNORE_LINE = "If you didn't ask for this, you can ignore it.";

// req: email.content
/** The one layout every email shares: its subject as a heading, its blocks, then the line to ignore it. */
export function layout(subject: string, blocks: Block[]): EmailContent {
  const all: Block[] = [...blocks, { kind: "paragraph", text: IGNORE_LINE }];
  return {
    subject,
    text: [subject, ...all.map(blockText)].join("\n\n"),
    html: [
      '<!doctype html><html><body style="font-family: system-ui, sans-serif; color: #1f2937; max-width: 32rem">',
      `<h1 style="font-size: 1.25rem">${escapeHtml(subject)}</h1>`,
      ...all.map(blockHtml),
      "</body></html>",
    ].join("\n"),
  };
}

function blockText(block: Block): string {
  return block.kind === "paragraph" ? block.text : `${block.label}:\n${block.url}`;
}

function blockHtml(block: Block): string {
  if (block.kind === "paragraph") {
    return `<p>${escapeHtml(block.text)}</p>`;
  }
  const url = escapeHtml(block.url);
  return [
    `<p><a href="${url}" style="display: inline-block; padding: 0.5rem 1rem; background: #1f2937; color: #ffffff; text-decoration: none; border-radius: 0.375rem">${escapeHtml(block.label)}</a></p>`,
    `<p style="font-size: 0.875rem">Or open this address: <a href="${url}">${url}</a></p>`,
  ].join("\n");
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}
