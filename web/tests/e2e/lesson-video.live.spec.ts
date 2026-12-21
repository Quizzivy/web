import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { API, apiAuth, apiResponse, signIn, TEACHER } from "./support/live";

/**
 * A lesson's video through the real API (T-R10.14): the size and length rules
 * live in the server's probe, so a mocked upload would only show that the page
 * can draw the mock. The MP4 is twelve seconds of H.264, which Playwright's
 * Chromium cannot decode, so what is asserted of it is what the server read:
 * its length, its place on the lesson after a reload, and the lesson being out.
 * A WebM is refused twice: by the page, from its name, and by the server, from
 * its bytes, when it calls itself an MP4.
 */
const MP4 = fileURLToPath(new URL("./fixtures/lesson.mp4", import.meta.url));
const WEBM = fileURLToPath(new URL("./fixtures/lesson.webm", import.meta.url));

test("a teacher puts a video on a lesson and publishes it, and a WebM is refused", async ({
  page,
  playwright,
}) => {
  const api = await playwright.request.newContext();
  const headers = await apiAuth(api, TEACHER);
  const make = async (path: string, data: object) => {
    const response = await api.post(`${API}${path}`, { headers, data });
    expect(response.status(), path).toBe(201);
    return ((await response.json()) as { id: string }).id;
  };
  const course = await make("/teacher/courses", { title: `Video ${Date.now()}` });
  let video: string | null = null;
  try {
    const unit = await make(`/teacher/courses/${course}/units`, {
      title: "Skimming",
      releaseRule: "open",
    });
    const lesson = await make(`/teacher/units/${unit}/lessons`, {
      kind: "video",
      title: "Scanning for numbers",
    });

    await signIn(page, TEACHER, /\/teacher/);
    await page.goto(`/teacher/courses/${course}/lessons/${lesson}`);
    const input = page.getByLabel("Chọn tệp từ máy");
    const refused = page
      .getByRole("alert")
      .filter({ hasText: "Không dùng được tệp này" });

    await input.setInputFiles(WEBM);
    await expect(refused).toContainText("lesson.webm");

    const answered = apiResponse(page, "POST", "/teacher/media");
    await input.setInputFiles({
      name: "renamed.mp4",
      mimeType: "video/mp4",
      buffer: await readFile(WEBM),
    });
    expect((await answered).status()).toBe(415);
    await expect(refused).toBeVisible();

    const stored = apiResponse(page, "POST", "/teacher/media");
    await input.setInputFiles(MP4);
    const answer = await stored;
    expect(answer.status()).toBe(201);
    video = ((await answer.json()) as { id: string }).id;
    const attached = page.getByRole("button", { name: "Thay video của bài học" });
    await expect(attached).toBeVisible();
    await expect(page.getByText(/^0:1[23] · /)).toBeVisible();

    await page.getByRole("button", { name: "Phát hành", exact: true }).click();
    await expect(
      page.getByText("Đã phát hành bài “Scanning for numbers”"),
    ).toBeVisible();

    await page.reload();
    await expect(attached).toBeVisible();
    const saved = await api.get(`${API}/teacher/lessons/${lesson}`, { headers });
    expect(await saved.json()).toMatchObject({
      status: "published",
      estimatedMinutes: 1,
      media: { id: video, kind: "video", mimeType: "video/mp4" },
    });
  } finally {
    await api.delete(`${API}/teacher/courses/${course}`, { headers });
    if (video !== null) await api.delete(`${API}/teacher/media/${video}`, { headers });
    await api.dispose();
  }
});
