import { expect, test } from "@playwright/test";
import {
  ADMIN,
  chooseOption,
  createAssignment,
  MINH_ANH,
  reviewAttempt,
  sharedApiAuth,
  signIn,
  signInAsAdmin,
  startAttempt,
  waitUntil,
} from "./support/live";

/**
 * T-V11.2: an answer typed offline before the deadline that reaches the server
 * after it. In the slow project, because the wait is real: the attempt is a
 * minute long, the contract's floor. The student is told that the answer does
 * not count, the mark stays what it was, and the teacher reads the answer
 * beside the one that counts and accepts it.
 */
test("T-V11.2: an answer typed offline reaches the teacher after the time ran out, and counts once accepted", async ({
  page,
  context,
  browser,
  playwright,
}) => {
  test.setTimeout(240_000);
  const api = await playwright.request.newContext();
  const staff = await browser.newContext();
  try {
    const admin = await sharedApiAuth(api, ADMIN);
    const assignmentId = await createAssignment(api, admin, {
      mode: "strict",
      studentId: MINH_ANH.id,
      closesAt: new Date(Date.now() + 2 * 60 * 60_000),
    });

    await signIn(page, MINH_ANH, /\/$/);
    const attemptId = await startAttempt(page, assignmentId);
    await chooseOption(page, "gone");
    await expect(page.getByText(/^Đã lưu /)).toBeVisible({ timeout: 30_000 });

    await context.setOffline(true);
    await chooseOption(page, "went");
    await page.getByRole("button", { name: "Câu 2", exact: true }).click();
    await page.getByRole("textbox").fill("I get up at six.");
    const { deadlineAt } = (await reviewAttempt(api, admin, attemptId)).attempt;
    await waitUntil(page, new Date(deadlineAt).getTime());
    await expect(
      page.getByText(
        /^Đã hết giờ làm bài\. 2 câu trả lời chưa gửi được đang giữ trên thiết bị này/,
      ),
    ).toBeVisible({ timeout: 15_000 });

    await context.setOffline(false);
    await expect(
      page.getByRole("heading", { name: "Đã hết giờ. Bài được nộp tự động." }),
    ).toBeVisible({ timeout: 40_000 });
    const notCounted = page.getByText(
      /ở câu 1, 2 đến sau khi hết giờ nên chưa được tính điểm/,
    );
    await expect(notCounted).toBeVisible();

    await page.getByRole("button", { name: "Xem bài đã nộp" }).click();
    await expect(page).toHaveURL(new RegExp(`/attempts/${attemptId}/result$`));
    await expect(notCounted).toBeVisible();
    await expect(
      page.getByText("Đến sau khi hết giờ, chưa tính điểm: went"),
    ).toBeVisible();

    const before = await reviewAttempt(api, admin, attemptId);
    expect(before.attempt.status).toBe("timed_out");
    expect(before.attempt.score).toMatchObject({ earned: 0, pendingManual: 0 });

    const teacher = await staff.newPage();
    await signInAsAdmin(teacher);
    await teacher.goto(`/teacher/attempts/${attemptId}`);
    await expect(
      teacher.getByRole("heading", { name: "2 câu trả lời đến sau khi hết giờ" }),
    ).toBeVisible();
    await teacher.getByRole("button", { name: "Chấp nhận 2 câu" }).click();
    await teacher
      .getByRole("alertdialog")
      .getByRole("button", { name: "Chấp nhận 2 câu" })
      .click();
    await expect(
      teacher.getByText(/^Câu 1, 2 đến sau khi hết giờ và đã được .* chấp nhận lúc/),
    ).toBeVisible();

    const after = await reviewAttempt(api, admin, attemptId);
    expect(after.attempt.score).toMatchObject({ earned: 2, pendingManual: 1 });
    await page.reload();
    await expect(
      page
        .getByText(
          "Câu trả lời này đến sau khi hết giờ và đã được giáo viên tính điểm.",
        )
        .first(),
    ).toBeVisible();
    await expect(notCounted).toBeHidden();
  } finally {
    await staff.close();
    await api.dispose();
  }
});
