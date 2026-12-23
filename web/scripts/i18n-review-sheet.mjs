// Writes every string of the product, Vietnamese beside English, as a CSV a
// native speaker reads in a spreadsheet (T-R11.13). What a student meets under
// pressure comes first, so a reader who stops early has read what matters most.
//
//   node scripts/i18n-review-sheet.mjs [file.csv] [--first N]
//
// `--first N` keeps the groups up to N of GROUPS. The email templates are the
// API's (server/internal/platform/email/templates/vi) and are read there.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SRC = path.resolve(import.meta.dirname, "../src");

/** What is read first, by the plan's order. The first pattern that fits a key wins. */
export const GROUPS = [
  [
    "Joining, taking a test, the result",
    /^(join|integrity|takeTest|result|student\.intro)\./,
  ],
  ["quizzivy.com, the consent and the notice", /^site:/],
  [
    "Signing in, errors, maintenance",
    /^(login|forgot|auth|setPassword|changePassword|error|notFound|forbidden|maintenance|splash)\./,
  ],
  ["The student's other pages", /^(student|notifications|messages|settings|media)\./],
  ["Flashcards and courses", /^(learning|vocabulary|courses)\./],
  ["What a role may do", /^(roles|role)\./],
  ["The teacher's and the Admin's pages", /./],
];

const FORMULA = /^[ \u00A0\u3000]*[=+\-@\t\r＝＋－＠]/u;

/** cell quotes a value for CSV, by the rules of the product's own exports: a value a spreadsheet would run as a formula gets an apostrophe first. */
export function cell(value) {
  const text = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function leaves(tree, at = []) {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[[...at, key].join("."), value]]
      : leaves(value, [...at, key]),
  );
}

const read = (file) =>
  new Map(leaves(JSON.parse(readFileSync(path.join(SRC, file), "utf8"))));

/** The string files, each with the name its rows carry. */
function files() {
  const surfaces = readdirSync(path.join(SRC, "lib/i18n/locales/vi")).map((name) => ({
    surface: name.replace(".json", ""),
    vi: `lib/i18n/locales/vi/${name}`,
    en: `lib/i18n/locales/en/${name}`,
    prefix: "",
  }));
  const site = "features/landing/locales";
  return [
    ...surfaces,
    { surface: "site", vi: `${site}/vi.json`, en: `${site}/en.json`, prefix: "site:" },
  ];
}

/** Which source files name a key: whole, as a plural's stem, or by the fixed head of a template. */
function usage() {
  const exact = new Map();
  const heads = new Map();
  const note = (map, key, file) => map.set(key, (map.get(key) ?? new Set()).add(file));
  for (const name of readdirSync(SRC, { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    const text = readFileSync(path.join(SRC, name), "utf8");
    for (const [, key] of text.matchAll(/["'`]([A-Za-z][\w-]*(?:\.[\w-]+)+)["'`]/g))
      note(exact, key, name);
    for (const [, head] of text.matchAll(/`([A-Za-z][\w-]*\.(?:[\w-]+\.)*[\w-]*)\$\{/g))
      note(heads, head, name);
  }
  return (key) => {
    const stem = key.replace(/_(one|other)$/, "");
    const found = new Set([...(exact.get(key) ?? []), ...(exact.get(stem) ?? [])]);
    if (found.size === 0)
      for (const [head, names] of heads)
        if (key.startsWith(head)) names.forEach((name) => found.add(name));
    return [...found].sort((a, b) => a.localeCompare(b));
  };
}

/** rows is one row per string, in the order they are to be read. */
export function rows() {
  const usedIn = usage();
  return files()
    .flatMap(({ surface, vi, en, prefix }) => {
      const english = read(en);
      return [...read(vi)].map(([key, value]) => {
        const group = GROUPS.findIndex(([, keys]) => keys.test(prefix + key)) + 1;
        const twin = english.get(key) ?? english.get(key.replace(/_other$/, "_one"));
        return { group, surface, key, vi: value, en: twin ?? "", used: usedIn(key) };
      });
    })
    .sort((a, b) => a.group - b.group);
}

export function sheet(list) {
  const head = [
    "Order",
    "Part",
    "File",
    "Key",
    "Vietnamese",
    "English",
    "Better Vietnamese",
    "Used in",
  ];
  const lines = list.map((row) => [
    String(row.group),
    GROUPS[row.group - 1][0],
    row.surface,
    row.key,
    row.vi,
    row.en,
    "",
    row.used.slice(0, 3).join(" ") +
      (row.used.length > 3 ? ` +${row.used.length - 3}` : ""),
  ]);
  return (
    "\uFEFF" +
    [head, ...lines].map((line) => line.map(cell).join(",")).join("\r\n") +
    "\r\n"
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--first");
  const most = at === -1 ? GROUPS.length : Number(args[at + 1]);
  if (at !== -1) args.splice(at, 2);
  const file = args[0] ?? "i18n-review.csv";
  const list = rows().filter((row) => row.group <= most);
  writeFileSync(file, sheet(list));
  GROUPS.slice(0, most).forEach(([name], index) => {
    const count = list.filter((row) => row.group === index + 1).length;
    process.stdout.write(`${index + 1}. ${name}: ${count}\n`);
  });
  process.stdout.write(`${list.length} strings -> ${file}\n`);
}
