import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import TestBuilderPage from "@/features/tests/pages/teacher/TestBuilderPage";
import { newTestState } from "@/features/tests/useNewTest";
import type { components } from "@/lib/api/schema";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { BASE, builderTest, choice, Q1, SECTION_ID, TEST_ID } from "./access-support";

type Test = components["schemas"]["Test"];
type Save = {
  title?: string;
  status?: string;
  expectedUpdatedAt: string;
  sections?: {
    id: string | null;
    title: string;
    units: { kind: string; id: string }[];
  }[];
};

const LATER = "2026-11-10T04:05:00Z";
const EDIT = `/teacher/tests/${TEST_ID}/edit`;
const made = (over: Partial<Test> = {}) =>
  builderTest("owner", {
    title: "Đề thi chưa đặt tên",
    assignments: { live: 0, scheduled: 0, closed: 0 },
    questionCount: 0,
    totalPoints: 0,
    sections: [],
    ...over,
  });

let stored: Test;
let saves: Save[];
let deleted: string[];

/** serve answers the calls a new test makes, keeping what it is told. */
function serve(test: Test) {
  stored = test;
  server.use(
    http.get(`${BASE}/teacher/tests/:id`, () =>
      contractJson("/teacher/tests/{id}", "get", 200, stored),
    ),
    http.patch(`${BASE}/teacher/tests/:id`, async ({ request }) => {
      const body = (await request.json()) as Save;
      saves.push(body);
      if (body.expectedUpdatedAt !== stored.updatedAt)
        return HttpResponse.json(
          {
            error: { code: "STALE_WRITE", message: "Đề đã thay đổi.", requestId: "r" },
          },
          { status: 409 },
        );
      stored = {
        ...stored,
        title: body.title ?? stored.title,
        status: (body.status as Test["status"]) ?? stored.status,
        updatedAt: LATER,
        sections:
          body.sections?.map((section, ordinal) => ({
            id: section.id ?? SECTION_ID,
            ordinal,
            title: section.title,
            instructions: null,
            units: section.units as never,
            questionIds: section.units
              .filter(({ kind }) => kind === "question")
              .map(({ id }) => id),
          })) ?? stored.sections,
      };
      return contractJson("/teacher/tests/{id}", "patch", 200, stored);
    }),
    http.delete(`${BASE}/teacher/tests/:id`, ({ params }) => {
      deleted.push(`${params["id"] as string} ${stored.status}`);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${BASE}/teacher/questions`, () =>
      contractJson("/teacher/questions", "post", 201, choice(Q1)),
    ),
    http.get(`${BASE}/teacher/questions/:id`, () =>
      contractJson("/teacher/questions/{id}", "get", 200, choice(Q1)),
    ),
  );
}

async function open(test: Test, state: unknown = newTestState(test)) {
  serve(test);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const list = ["teacher-tests", { tab: "all" }];
  client.setQueryData(list, { items: [test, { ...test, id: "another" }], total: 2 });
  const router = createMemoryRouter(
    [
      { path: "/teacher/tests/:id/edit", element: <TestBuilderPage /> },
      { path: "/teacher/tests/:id", element: <p>detail page</p> },
      { path: "/teacher/tests", element: <p>tests list</p> },
      { path: "/teacher/imports/new", element: <p>new import</p> },
    ],
    { initialEntries: ["/teacher/tests", { pathname: EDIT, state }] },
  );
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  const outline = await screen.findByRole(
    "button",
    { name: /^Thêm câu hỏi/ },
    { timeout: 5000 },
  );
  const listed = () =>
    client.getQueryData<{ items: { id: string }[] }>(list)!.items.map(({ id }) => id);
  return { router, outline, listed };
}

/** settled waits past the moment a departure decides on. */
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

beforeEach(() => {
  viewport(1280);
  saves = [];
  deleted = [];
  useAuthStore.setState({
    isBootstrapping: false,
    accessToken: "t",
    user: teacherUser,
  });
});
afterEach(() => {
  useAuthStore.getState().clearSession();
  vi.restoreAllMocks();
});

describe("a test with nothing in it", () => {
  it("has its first section, so every way to add is ready", async () => {
    const { outline } = await open(made());
    expect(screen.getByRole("button", { name: /^Phần 1/ })).toBeVisible();
    expect(outline).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Bài đọc, điền từ, bài nghe" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Từ ngân hàng câu hỏi" })).toBeEnabled();
    await settled();
    expect(saves).toEqual([]);
  });

  it("offers the four ways to begin where the question editor will be", async () => {
    await open(made());
    const pane = screen.getByRole("region", { name: "Bắt đầu đề này" });
    const link = await within(pane).findByRole("link");
    expect(
      [...within(pane).getAllByRole("button"), link].map(
        (row) => row.querySelector("span > span")?.textContent,
      ),
    ).toEqual([
      "Viết câu hỏi mới",
      "Bài đọc, điền từ, bài nghe",
      "Từ ngân hàng câu hỏi",
      "Nhập từ Word, PDF hoặc dán đề",
    ]);
    expect(link).toHaveAttribute("href", "/teacher/imports/new");
  });

  it("puts them above the outline where the two are stacked", async () => {
    const { resize } = viewport(1280);
    await open(made());
    const paneFirst = () =>
      screen
        .getByRole("region", { name: "Bắt đầu đề này" })
        .compareDocumentPosition(screen.getByRole("button", { name: /^Phần 1/ })) ===
      Node.DOCUMENT_POSITION_FOLLOWING;
    expect(paneFirst()).toBe(false);
    act(() => resize(360));
    await waitFor(() => expect(paneFirst()).toBe(true));
  });

  it("offers no import where this deployment has none", async () => {
    server.use(
      http.get(`${BASE}/teacher/imports/capabilities`, () =>
        HttpResponse.json({ intakeEnabled: false, processingEnabled: false }),
      ),
    );
    await open(made());
    await settled();
    expect(
      within(screen.getByRole("region", { name: "Bắt đầu đề này" })).queryByRole(
        "link",
      ),
    ).toBeNull();
  });

  it("opens a first question in Phần 1, and saves both together", async () => {
    const user = userEvent.setup();
    await open(made());
    await user.click(screen.getByRole("button", { name: /^Viết câu hỏi mới/ }));
    expect(
      await screen.findByRole(
        "textbox",
        { name: "Nội dung câu hỏi" },
        { timeout: 5000 },
      ),
    ).toBeVisible();
    expect(screen.queryByRole("region", { name: "Bắt đầu đề này" })).toBeNull();
    await waitFor(() => expect(saves).toHaveLength(1), { timeout: 4000 });
    expect(saves[0]!.sections).toEqual([
      expect.objectContaining({
        id: null,
        title: "Phần 1",
        units: [{ kind: "question", id: Q1 }],
      }),
    ]);
  });

  it("saves Phần 1 before it stores a passage in it", async () => {
    const owners: unknown[] = [];
    const user = userEvent.setup();
    await open(made());
    server.use(
      http.post(`${BASE}/teacher/question-groups`, async ({ request }) => {
        owners.push(
          ((await request.json()) as { ownerSectionId: string }).ownerSectionId,
        );
        return HttpResponse.json(
          { error: { code: "INTERNAL", message: "Dừng ở đây.", requestId: "r" } },
          { status: 500 },
        );
      }),
    );
    await user.click(
      within(screen.getByRole("region", { name: "Bắt đầu đề này" })).getByRole(
        "button",
        {
          name: /^Bài đọc, điền từ, bài nghe/,
        },
      ),
    );
    await user.click(await screen.findByText("Bài điền từ"));
    await waitFor(() => expect(owners).toEqual([SECTION_ID]));
    expect(saves[0]!.sections).toEqual([
      expect.objectContaining({ id: null, title: "Phần 1", units: [] }),
    ]);
  });
});

describe("leaving a new test", () => {
  it("deletes it unasked when nothing was written in it", async () => {
    const { router, listed } = await open(made());
    await settled();
    expect(deleted).toEqual([]);
    await act(() => router.navigate(-1));
    expect(screen.getByText("tests list")).toBeVisible();
    await waitFor(() => expect(deleted).toEqual([`${TEST_ID} archived`]));
    expect(listed()).toEqual(["another"]);
    expect(saves).toEqual([
      { status: "archived", expectedUpdatedAt: builderTest("owner").updatedAt },
    ]);
  });

  it("deletes it when the teacher goes on to import a file", async () => {
    const user = userEvent.setup();
    await open(made());
    await user.click(await screen.findByRole("link", { name: /^Nhập từ Word/ }));
    expect(screen.getByText("new import")).toBeVisible();
    await waitFor(() => expect(deleted).toHaveLength(1));
  });

  it("keeps a test that was given a name", async () => {
    const user = userEvent.setup();
    const { router, listed } = await open(made());
    await user.click(screen.getByRole("button", { name: /^Tên đề thi/ }));
    await user.type(screen.getByRole("textbox", { name: "Tên đề thi" }), " 5{Enter}");
    await waitFor(() => expect(saves).toHaveLength(1), { timeout: 4000 });
    await act(() => router.navigate(-1));
    await settled();
    expect(deleted).toEqual([]);
    expect(listed()).toContain(TEST_ID);
  });

  it.each([
    ["it was not made on this visit", made(), null],
    ["it was changed since", made({ updatedAt: LATER }), newTestState(made())],
    ["it is shared", made({ sharedWith: 1 }), newTestState(made())],
  ])("keeps an empty test when %s", async (_, test, state) => {
    const { router } = await open(test, state);
    await act(() => router.navigate(-1));
    await settled();
    expect(saves).toEqual([]);
    expect(deleted).toEqual([]);
  });

  it("keeps it on the way to a page of its own", async () => {
    const { router } = await open(made());
    await act(() => router.navigate(`/teacher/tests/${TEST_ID}#versions`));
    expect(screen.getByText("detail page")).toBeVisible();
    await settled();
    expect(deleted).toEqual([]);
  });

  it("keeps it when someone changed it meanwhile", async () => {
    const { router } = await open(made());
    stored = { ...stored, updatedAt: LATER };
    await act(() => router.navigate(-1));
    await waitFor(() => expect(saves).toHaveLength(1));
    await settled();
    expect(deleted).toEqual([]);
  });
});
