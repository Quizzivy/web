import remarkParse from "remark-parse";
import { unified } from "unified";
import { gfmSubset } from "@/components/shared/content/markdownGfm";
import { blanksAsGaps } from "./placeholders";

const parser = unified().use(remarkParse).use(gfmSubset);

/** What Markdown can start with or be made of. A prompt with none of it is its own plain text. */
const MARKDOWN = /[\\`*_[\]<>#~|&=]|^[ \t]{0,3}(?:[-+]|\d{1,9}[.)])/m;

const HOLDS_BLOCKS = new Set([
  "root",
  "blockquote",
  "list",
  "listItem",
  "table",
  "tableRow",
]);

interface MarkdownNode {
  type: string;
  value?: string;
  alt?: string | null | undefined;
  children?: readonly MarkdownNode[];
}

/** textOf is what a reader sees of the node: the words, without the tags `Markdown` strips. */
function textOf(node: MarkdownNode): string {
  if (node.type === "html") return "";
  if (node.type === "break") return " ";
  if (node.children)
    return node.children.map(textOf).join(HOLDS_BLOCKS.has(node.type) ? " " : "");
  return node.value ?? node.alt ?? "";
}

/**
 * promptLine is a question's prompt as plain text on one line, with a blank's
 * marker drawn as a gap: a row of a list, the outline of a test, a label. Only
 * a prompt without rich content is Markdown; beside rich content, `prompt` is
 * its plain text already.
 */
export function promptLine({
  prompt,
  promptContent,
}: Readonly<{ prompt: string; promptContent?: unknown }>): string {
  const text =
    promptContent == null && MARKDOWN.test(prompt)
      ? textOf(parser.parse(prompt))
      : prompt;
  return blanksAsGaps(text).replace(/\s+/gu, " ").trim();
}
