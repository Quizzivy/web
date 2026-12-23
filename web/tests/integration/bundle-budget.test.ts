import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { beforeAll, describe, expect, it } from "vitest";
import type { Surface } from "@/lib/i18n/surfaces";

/**
 * T-R11.12b (the old T-5.4): how much JavaScript a page asks for before it can
 * be drawn, per route, against `bundle-budgets.json`. A page's first load is
 * the entry, the layouts and the page its address matches, everything those
 * import statically, and the Vietnamese strings its tree waits for. What a page
 * fetches later (a dialog, an editor, the English strings) is not in it.
 *
 * A budget is a measurement plus ten per cent. Raising one is a change to that
 * file, read in a pull request, with its reason in the message.
 */
const ROOT = resolve(import.meta.dirname, "../..");

type OutputChunk = {
  type: "chunk";
  isEntry: boolean;
  fileName: string;
  moduleIds: readonly string[];
  imports: string[];
  code: string;
};
type BuildOutput = { output: ({ type: "asset" } | OutputChunk)[] };

type Route = {
  /** The modules under `src/` the router loads for the address, layouts first. */
  modules: readonly string[];
  surfaces: readonly Surface[];
};

const STUDENT_LAYOUT = "layouts/StudentLayout.tsx";
const TEACHER_LAYOUT = "layouts/TeacherLayout.tsx";

const ROUTES: Record<string, Route> = {
  "/login": { modules: ["features/auth/pages/LoginPage.tsx"], surfaces: ["auth"] },
  "/join/:code": {
    modules: ["features/join/pages/JoinPage.tsx"],
    surfaces: ["student"],
  },
  "student home": {
    modules: [STUDENT_LAYOUT, "features/assignments/pages/StudentHomePage.tsx"],
    surfaces: ["student"],
  },
  "/attempts/:attemptId": {
    modules: ["layouts/FocusLayout.tsx", "features/take-test/pages/TakeTestPage.tsx"],
    surfaces: ["student"],
  },
  "/learn/flashcards": {
    modules: [STUDENT_LAYOUT, "features/learn/pages/FlashcardsPage.tsx"],
    surfaces: ["student"],
  },
  "/teacher": {
    modules: [
      TEACHER_LAYOUT,
      "features/dashboard/pages/teacher/TeacherDashboardPage.tsx",
    ],
    surfaces: ["teacher"],
  },
  "/teacher/tests/:id/edit": {
    modules: [TEACHER_LAYOUT, "features/tests/pages/teacher/TestBuilderPage.tsx"],
    surfaces: ["teacher"],
  },
  "/admin": {
    modules: [
      "layouts/AdminLayout.tsx",
      "features/admin-overview/pages/admin/OverviewPage.tsx",
    ],
    surfaces: ["teacher", "admin"],
  },
};

const budgets = JSON.parse(
  readFileSync(resolve(ROOT, "bundle-budgets.json"), "utf8"),
) as Record<string, number>;

let chunks: OutputChunk[];

beforeAll(async () => {
  // As landing-bundle.test.ts: inside vitest NODE_ENV is "test", and Vite would
  // count the development builds of the libraries.
  const result = (await build({
    root: ROOT,
    configFile: resolve(ROOT, "vite.config.ts"),
    logLevel: "silent",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    resolve: { conditions: ["module", "browser", "production"] },
    build: { write: false },
  })) as unknown as BuildOutput | BuildOutput[];
  const { output } = Array.isArray(result) ? result[0]! : result;
  chunks = output.filter((item): item is OutputChunk => item.type === "chunk");
}, 180_000);

const posix = (id: string) => id.replace(/\\/g, "/");

function holding(module: string): OutputChunk {
  const found = chunks.find((chunk) =>
    chunk.moduleIds.some((id) => posix(id).endsWith(`/src/${module}`)),
  );
  if (!found) throw new Error(`no chunk holds src/${module}: has the page moved?`);
  return found;
}

function firstLoad(route: Route): OutputChunk[] {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const pending = [
    ...chunks.filter((chunk) => chunk.isEntry),
    ...route.modules.map(holding),
    ...route.surfaces.map((name) => holding(`lib/i18n/locales/vi/${name}.json`)),
  ];
  const seen = new Map<string, OutputChunk>();
  while (pending.length) {
    const chunk = pending.pop()!;
    if (seen.has(chunk.fileName)) continue;
    seen.set(chunk.fileName, chunk);
    for (const name of chunk.imports) {
      const dependency = byName.get(name);
      if (dependency) pending.push(dependency);
    }
  }
  return [...seen.values()];
}

const gzipped = (list: readonly OutputChunk[]) =>
  list.reduce((total, chunk) => total + gzipSync(chunk.code).byteLength, 0);

describe("the first load of a page (T-R11.12b)", () => {
  it("has a budget for every route measured, and no other", () => {
    expect(Object.keys(budgets).sort((a, b) => a.localeCompare(b))).toEqual(
      ["quizzivy.com", ...Object.keys(ROUTES)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it.each(Object.keys(ROUTES))("%s is within its budget", (name) => {
    const bytes = gzipped(firstLoad(ROUTES[name]!));
    expect(
      bytes,
      `${name} asks for ${bytes} bytes of JavaScript, gzip. Find what was added (a static import that could be a dynamic one?) before raising its line in bundle-budgets.json`,
    ).toBeLessThanOrEqual(budgets[name]!);
  });

  it.each([
    "/login",
    "/join/:code",
    "student home",
    "/attempts/:attemptId",
    "/learn/flashcards",
  ])("%s asks for no editor, no drag library and no page of the consoles", (name) => {
    const modules = firstLoad(ROUTES[name]!).flatMap((chunk) =>
      chunk.moduleIds.map(posix),
    );
    expect(
      modules.filter((id) =>
        /@tiptap|prosemirror|parse5|@dnd-kit|\/pages\/(teacher|admin)\/|\/layouts\/(Teacher|Admin)Layout\./.test(
          id,
        ),
      ),
    ).toEqual([]);
  });
});
