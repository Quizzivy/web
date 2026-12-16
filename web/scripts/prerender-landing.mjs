// Writes the landing site's listed pages with their markup and head already
// in the HTML (Quizzivy/web#192), so a crawler that runs no script reads the
// page's words, its heading, its canonical address and its structured data.
// `pnpm build:landing` runs it after the site's build and the server build
// of src/features/landing/prerender.tsx; it then removes that server build.
import { Buffer } from "node:buffer";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const SITE = path.join(ROOT, "dist-landing");
const SERVER = path.join(ROOT, "dist-landing-prerender");

/** Each listed page and the file a static host serves it from. */
const PAGES = [
  ["/", "index.html"],
  ["/privacy", "privacy.html"],
];

const ROOT_DIV = '<div id="root"></div>';

function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttribute(text) {
  return escapeText(text).replaceAll('"', "&quot;");
}

function once(html, needle, file) {
  const at = html.indexOf(needle);
  if (at === -1 || html.indexOf(needle, at + 1) !== -1)
    throw new Error(`${file}: expected ${needle} exactly once`);
}

const { render } = await import(pathToFileURL(path.join(SERVER, "prerender.js")).href);
const shell = readFileSync(path.join(SITE, "index.html"), "utf8");
once(shell, ROOT_DIV, "index.html");
once(shell, "</title>", "index.html");

for (const [page, file] of PAGES) {
  const { html, title, canonical, structuredData } = await render(page);
  if (!html.includes("<h1"))
    throw new Error(`${page}: the prerendered page has no <h1>`);
  const head = [];
  if (canonical !== null)
    head.push(`<link rel="canonical" href="${escapeAttribute(canonical)}" />`);
  if (structuredData !== null)
    head.push(`<script type="application/ld+json">${structuredData}</script>`);
  const lines = head.map((line) => "    " + line + "\n").join("");
  const out = shell
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeText(title)}</title>`)
    .replace("</head>", () => lines + "  </head>")
    .replace(ROOT_DIV, () => `<div id="root">${html}</div>`);
  writeFileSync(path.join(SITE, file), out);
  const size = Buffer.byteLength(out);
  process.stdout.write(`prerendered ${page} -> ${file} (${size} bytes)\n`);
}

rmSync(SERVER, { recursive: true, force: true });
