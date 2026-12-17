import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import type { components } from "@/lib/api/schema";
import { adminUser, sessionAs, studentUser, stubApi } from "./support/api";
import { STAFF_HOST, STUDENT_HOST } from "./support/hosts";
import { contractJson } from "../support/contractResponse";

/**
 * Message attachment preview in the built app (DG-234): a
 * thread's pictures in their bubbles, the picture viewer (open, next, zoom,
 * Esc), and a PDF's first page drawn by pdf.js, on the staff host and the
 * student host, at 1280 and 360. Every API answer is checked against the
 * contract; the five-minute R2 links answer with small fixtures.
 */

type Schemas = components["schemas"];
type Attachment = Schemas["MessageAttachment"];

const NOW = new Date("2026-12-17T14:30:00Z");
const API = "http://localhost:8080";
const R2 = "https://quizzivy-media.e2e.r2.cloudflarestorage.com";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const JPEG = fixture("board.jpg");
const JPEG_SMALL = fixture("board-small.jpg");
const PDF = fixture("guide.pdf");

const uid = (n: number, head = "0193") =>
  `${head}0000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;

const TEACHER = { id: uid(1, "0195"), name: "Giàu Bùi" };
const BAO = { id: uid(101, "0192"), name: "Nguyễn Gia Bảo" };
const EVENING = { id: uid(11, "0191"), name: "IELTS Foundation A" };

function picture(n: number, filename: string): Attachment {
  return {
    id: uid(900 + n),
    filename,
    bytes: JPEG.byteLength,
    preview: { width: 320, height: 240 },
    mimeType: "image/jpeg",
  };
}

const BOARD = picture(1, "Bảng 16-12.jpg");
const CHART = picture(2, "Task 1 - bảo tàng.jpg");
const CARD = picture(3, "Thẻ Part 2.jpg");
const GUIDE: Attachment = {
  id: uid(904),
  filename: "Hướng dẫn thi thử.pdf",
  bytes: PDF.byteLength,
  preview: null,
  mimeType: "application/pdf",
};

const at = (time: string) => new Date(`2026-12-17T${time}:00+07:00`).toISOString();

type Said = Readonly<{
  n: number;
  fromTeacher: boolean;
  body: string | null;
  time: string;
  attachment?: Attachment;
}>;

const THREAD: readonly Said[] = [
  { n: 1, fromTeacher: false, body: "Cô ơi em gửi bài ạ.", time: "19:58" },
  { n: 2, fromTeacher: true, body: null, time: "21:40", attachment: BOARD },
  { n: 3, fromTeacher: true, body: null, time: "21:40", attachment: CHART },
  { n: 4, fromTeacher: true, body: "Thẻ Part 2 nhé.", time: "21:41", attachment: CARD },
  {
    n: 5,
    fromTeacher: true,
    body: "Hướng dẫn làm bài thi thử, em đọc trước nhé.",
    time: "21:42",
    attachment: GUIDE,
  },
];

async function contract(
  route: Route,
  path: string,
  method: string,
  status: number,
  body: unknown,
) {
  if (status === 204) {
    await route.fulfill({ status });
    return;
  }
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(await contractJson(path, method, status, body).json()),
  });
}

/** serveR2 answers the signed links: a picture's preview or original, and the PDF. */
async function serveR2(page: Page, asked: string[]) {
  await page.route(`${R2}/**`, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url.pathname);
    const headers = { "access-control-allow-origin": "*" };
    if (url.pathname.endsWith(".pdf"))
      await route.fulfill({
        status: 200,
        headers,
        contentType: "application/pdf",
        body: PDF,
      });
    else
      await route.fulfill({
        status: 200,
        headers,
        contentType: "image/jpeg",
        body: url.pathname.includes("/preview/") ? JPEG_SMALL : JPEG,
      });
  });
}

function linkTo(id: string, variant: string | null): Schemas["AttachmentUrl"] {
  const file = [BOARD, CHART, CARD, GUIDE].find((a) => a.id === id)!;
  const ext = file.mimeType === "application/pdf" ? "pdf" : "jpg";
  return {
    url: `${R2}/messages/${variant ?? "original"}/${id}.${ext}?X-Amz-Expires=300`,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  };
}

async function prepareStaff(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    localStorage.setItem("quizzivy.theme", "light");
    localStorage.setItem("quizzivy.locale", "vi");
  });
  const teacher = {
    ...adminUser,
    id: TEACHER.id,
    email: "giau@example.com",
    fullName: TEACHER.name,
    workspaces: ["teacher"],
  };
  const messages: Schemas["StaffMessage"][] = THREAD.map((m) => ({
    id: uid(300 + m.n),
    sender: m.fromTeacher
      ? { id: TEACHER.id, name: TEACHER.name, avatarUrl: null, side: "staff" }
      : { id: BAO.id, name: BAO.name, avatarUrl: null, side: "student" },
    body: m.body,
    attachment: m.attachment ?? null,
    createdAt: at(m.time),
    mine: m.fromTeacher,
  }));
  const variants: (string | null)[] = [];
  const asked: string[] = [];
  await stubApi(page, {
    ...sessionAs(teacher),
    "GET /teacher/summary": (route) =>
      contract(route, "/teacher/summary", "get", 200, {
        liveAssignments: 0,
        answersToGrade: 0,
        unreadNotifications: 0,
        sharedWithMe: 0,
        unreadMessages: 0,
      }),
    "GET /teacher/messages/threads": (route) =>
      contract(route, "/teacher/messages/threads", "get", 200, {
        threads: [
          {
            thread: { kind: "direct", classId: null, studentId: BAO.id },
            title: BAO.name,
            avatarUrl: null,
            classNames: [EVENING.name],
            otherClassNames: [],
            studentCount: null,
            former: false,
            candidate: false,
            disabled: false,
            lastMessageAt: at("21:42"),
            preview: { text: THREAD.at(-1)!.body, attachmentName: null, mine: true },
            unread: 0,
          },
        ],
      }),
    "GET /teacher/messages/colleagues": (route) =>
      contract(route, "/teacher/messages/colleagues", "get", 200, { threads: [] }),
  });
  await page.route(`${API}/teacher/messages/students/*`, (route) =>
    contract(route, "/teacher/messages/students/{studentId}", "get", 200, {
      student: {
        id: BAO.id,
        name: BAO.name,
        avatarUrl: null,
        classes: [EVENING],
        otherClassNames: [],
        former: false,
        disabled: false,
        canPost: true,
      },
      messages,
      contextEvents: [],
      nextBefore: null,
      latestId: messages.at(-1)!.id,
    }),
  );
  await page.route(`${API}/teacher/messages/students/*/read`, (route) =>
    contract(route, "/teacher/messages/students/{studentId}/read", "post", 204, null),
  );
  await page.route(`${API}/teacher/messages/attachments/*`, (route) => {
    const url = new URL(route.request().url());
    const variant = url.searchParams.get("variant");
    variants.push(variant);
    return contract(
      route,
      "/teacher/messages/attachments/{id}",
      "get",
      200,
      linkTo(url.pathname.split("/").at(-1)!, variant),
    );
  });
  await serveR2(page, asked);
  return { variants, asked };
}

async function prepareStudent(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    localStorage.setItem("quizzivy.theme", "dark");
    localStorage.setItem("quizzivy.locale", "vi");
  });
  const me = { ...studentUser, id: BAO.id, fullName: BAO.name };
  const messages: Schemas["StudentMessage"][] = THREAD.map((m) => ({
    id: uid(300 + m.n),
    sender: m.fromTeacher
      ? { id: TEACHER.id, name: TEACHER.name, avatarUrl: null }
      : { id: BAO.id, name: BAO.name, avatarUrl: null },
    body: m.body,
    attachment: m.attachment ?? null,
    createdAt: at(m.time),
    mine: !m.fromTeacher,
  }));
  const variants: (string | null)[] = [];
  const asked: string[] = [];
  await stubApi(page, {
    ...sessionAs(me),
    "GET /me/summary": (route) =>
      contract(route, "/me/summary", "get", 200, {
        unreadNotifications: 0,
        unreadMessages: 0,
      }),
    "GET /app/messages/threads": (route) =>
      contract(route, "/app/messages/threads", "get", 200, {
        threads: [
          {
            thread: { kind: "direct", classId: null, teacherId: TEACHER.id },
            title: TEACHER.name,
            avatarUrl: null,
            classNames: [EVENING.name],
            former: false,
            lastMessageAt: at("21:42"),
            preview: { text: THREAD.at(-1)!.body, attachmentName: null, mine: false },
            unread: 0,
          },
        ],
      }),
  });
  await page.route(`${API}/app/messages/teachers/*`, (route) =>
    contract(route, "/app/messages/teachers/{teacherId}", "get", 200, {
      teacher: {
        id: TEACHER.id,
        name: TEACHER.name,
        avatarUrl: null,
        classNames: [EVENING.name],
        former: false,
        canPost: true,
      },
      messages,
      nextBefore: null,
      latestId: messages.at(-1)!.id,
    }),
  );
  await page.route(`${API}/app/messages/teachers/*/read`, (route) =>
    contract(route, "/app/messages/teachers/{teacherId}/read", "post", 204, null),
  );
  await page.route(`${API}/app/messages/attachments/*`, (route) => {
    const url = new URL(route.request().url());
    const variant = url.searchParams.get("variant");
    variants.push(variant);
    return contract(
      route,
      "/app/messages/attachments/{id}",
      "get",
      200,
      linkTo(url.pathname.split("/").at(-1)!, variant),
    );
  });
  await serveR2(page, asked);
  return { variants, asked };
}

const viewer = (page: Page) => page.locator('[data-slot="media-viewer"]');
const shownPicture = (page: Page) =>
  viewer(page).locator('[data-slot="viewer-picture"]');

/** loaded waits until an <img> has decoded a picture. */
async function loaded(page: Page, selector: string) {
  await expect
    .poll(() =>
      page
        .locator(selector)
        .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);
}

/**
 * openSecond checks the thread's pictures, opens the second in the viewer,
 * moves to the next, zooms in and back, and closes with Esc, the focus back on
 * the picture that opened it.
 */
async function openSecond(page: Page, wide: boolean) {
  const opener = page.getByRole("button", { name: `Xem ảnh ${CHART.filename}` });
  await opener.scrollIntoViewIfNeeded();
  await loaded(
    page,
    `[data-slot="message-picture"][aria-label="Xem ảnh ${CHART.filename}"] img`,
  );
  await opener.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName(`${CHART.filename}, ảnh 2 trên 3`);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-slot="viewer-count"]')).toHaveText("2 / 3");
  await loaded(page, `[data-slot="viewer-picture"] img[alt="${CHART.filename}"]`);
  await expect(dialog.getByRole("status")).toHaveCount(0);

  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator('[data-slot="viewer-count"]')).toHaveText("3 / 3");
  await expect(dialog).toHaveAccessibleName(`${CARD.filename}, ảnh 3 trên 3`);

  await expect(shownPicture(page)).toHaveAttribute("data-zoom", "fit");
  if (wide) {
    await dialog.getByRole("button", { name: "Phóng to" }).click();
    await expect(shownPicture(page)).not.toHaveAttribute("data-zoom", "fit");
    await dialog.getByRole("button", { name: "Vừa màn hình" }).click();
  } else {
    await page.keyboard.press("+");
    await expect(shownPicture(page)).not.toHaveAttribute("data-zoom", "fit");
    await page.keyboard.press("0");
  }
  await expect(shownPicture(page)).toHaveAttribute("data-zoom", "fit");
  await expect(dialog.getByRole("button", { name: "Ảnh trước" })).toHaveCount(
    wide ? 1 : 0,
  );
  await expect(
    dialog.getByText("Vuốt sang để xem ảnh khác, vuốt xuống để đóng."),
  ).toHaveCount(wide ? 0 : 1);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
}

for (const [width, height] of [
  [1280, 900],
  [360, 780],
] as const) {
  const wide = width > 640;

  test(`staff host at ${width}: a teacher's thread shows its pictures and PDF, and the viewer opens, moves, zooms and closes`, async ({
    page,
  }) => {
    const { variants, asked } = await prepareStaff(page);
    await page.setViewportSize({ width, height });
    await page.goto(`${STAFF_HOST}/teacher/messages/student/${BAO.id}`);
    const stream = page.getByRole("log");
    await expect(
      stream.getByRole("button", { name: `Xem ảnh ${BOARD.filename}` }),
    ).toBeVisible();

    // The PDF's first page is drawn by pdf.js and the chip gains the page count.
    await stream.getByText(GUIDE.filename).scrollIntoViewIfNeeded();
    await expect(stream.getByText(/^PDF · 2 trang · /)).toBeVisible();
    await expect(
      stream.getByRole("button", { name: `Tải xuống ${GUIDE.filename}` }),
    ).toBeVisible();

    await openSecond(page, wide);
    expect(variants).toContain("preview");
    expect(variants).toContain("original");
    expect(asked.some((path) => path.includes("/preview/"))).toBe(true);

    // The PDF viewer: its pages and count, and Esc.
    await stream.getByRole("button", { name: `Xem ${GUIDE.filename}` }).click();
    const pdf = page.getByRole("dialog", { name: GUIDE.filename });
    await expect(pdf.getByText("Trang 1 / 2")).toBeVisible();
    await expect(pdf.locator("[data-page]")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test(`student host at ${width}: the teacher's pictures open in the viewer, which moves, zooms and closes`, async ({
    page,
  }) => {
    const { variants } = await prepareStudent(page);
    await page.setViewportSize({ width, height });
    await page.goto(`${STUDENT_HOST}/messages/teacher/${TEACHER.id}`);
    const stream = page.getByRole("log");
    await expect(
      stream.getByRole("button", { name: `Xem ảnh ${BOARD.filename}` }),
    ).toBeVisible();
    await openSecond(page, wide);
    expect(variants).toContain("preview");
    expect(variants).toContain("original");
  });
}
