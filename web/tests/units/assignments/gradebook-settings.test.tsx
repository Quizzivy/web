import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { useAuthStore } from "@/stores/auth";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import {
  DETAIL_API,
  DETAIL_ID,
  detailAssignment,
  renderDetail,
  serveDetail,
} from "@tests/support/assignmentDetail";
import {
  TEST_ID,
  installWizardServer,
  renderWizard,
  requests,
} from "@tests/support/assignmentWizard";
import { draftOf, emptyDraft } from "@/features/assignments/draft";
import { gradebookSchema } from "@/features/assignments/gradebook";
import "@/lib/i18n";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function summary() {
  return screen.getByRole("complementary", { name: "Tóm tắt bài giao" });
}

function gradebookGroup() {
  return screen.getByRole("region", { name: "Sổ điểm" });
}

describe("the wizard's Gradebook group (DG-93)", () => {
  beforeEach(installWizardServer);

  it("opens as a test of weight 10, and the summary says so", async () => {
    renderWizard("/teacher/assignments/new?step=3");
    const group = await screen.findByRole("region", { name: "Sổ điểm" });
    const kinds = within(group).getByRole("group", { name: "Tính là" });
    expect(within(kinds).getByRole("button", { name: "Bài kiểm tra" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(kinds).getByRole("button", { name: "Bài tập" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const weight = within(group).getByRole("spinbutton", { name: "Trọng số" });
    expect(weight).toHaveValue("10%");
    expect(weight).toHaveAttribute("aria-valuemin", "0");
    expect(weight).toHaveAttribute("aria-valuemax", "100");
    expect(
      within(group).getByText(
        "Phần của bài này trong điểm tổng kết của học kỳ. Đặt 0 để không tính vào điểm tổng kết.",
      ),
    ).toBeVisible();
    const line = within(summary()).getByText("Sổ điểm").closest("div");
    expect(line).toHaveTextContent("Sổ điểmBài kiểm tra · 10%");
  });

  it("moves the weight by 5 and stops it at 0 and at 100", async () => {
    const user = userEvent.setup();
    renderWizard("/teacher/assignments/new?step=3");
    const weight = within(
      await screen.findByRole("region", { name: "Sổ điểm" }),
    ).getByRole("spinbutton", { name: "Trọng số" });
    await user.click(weight);
    await user.keyboard("{ArrowUp}");
    expect(weight).toHaveAttribute("aria-valuenow", "15");
    await user.keyboard("{Home}");
    expect(weight).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{ArrowDown}");
    expect(weight).toHaveAttribute("aria-valuenow", "0");
    expect(
      within(gradebookGroup()).getByRole("button", { name: "Giảm" }),
    ).toBeDisabled();
    await user.keyboard("{End}");
    expect(weight).toHaveAttribute("aria-valuenow", "100");
    await user.keyboard("{ArrowUp}");
    expect(weight).toHaveAttribute("aria-valuenow", "100");
    expect(
      within(gradebookGroup()).getByRole("button", { name: "Tăng" }),
    ).toBeDisabled();
    await user.keyboard("250{Enter}");
    expect(weight).toHaveAttribute("aria-valuenow", "100");
    await user.tab();
    expect(within(summary()).getByText("Bài kiểm tra · 100%")).toBeVisible();
  });

  it("keeps the category and the weight with a saved draft (DG-65)", async () => {
    const user = userEvent.setup();
    renderWizard(`/teacher/assignments/new?test=${TEST_ID}&step=3`);
    const group = await screen.findByRole("region", { name: "Sổ điểm" });
    await user.click(within(group).getByRole("button", { name: "Bài tập" }));
    const weight = within(group).getByRole("spinbutton", { name: "Trọng số" });
    await user.click(weight);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    await user.tab();
    expect(within(summary()).getByText("Bài tập · 20%")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() => expect(requests.posted).toHaveLength(1));
    expect(requests.posted[0]).toMatchObject({
      draft: true,
      gradebook: { category: "homework", weight: 20 },
    });
  });
});

describe("the Settings tab's Gradebook card (DG-93)", () => {
  beforeEach(() => useAuthStore.getState().setSession("token", teacherUser));

  it("is editable while the assignment is live, and saves only how it counts", async () => {
    const a = detailAssignment({ gradebook: { category: "test", weight: 25 } });
    const calls = serveDetail(a);
    server.use(
      http.patch(
        `${DETAIL_API}/teacher/assignments/${DETAIL_ID}`,
        async ({ request }) => {
          const body = (await request.json()) as (typeof calls.patches)[number] & {
            gradebook: { category: "test" | "homework"; weight: number };
          };
          calls.patches.push(body);
          return contractJson("/teacher/assignments/{id}", "patch", 200, {
            ...a,
            gradebook: body.gradebook,
          });
        },
      ),
    );
    const user = renderDetail("settings");
    const card = await screen.findByRole("region", { name: "Sổ điểm" });
    expect(
      within(screen.getByRole("region", { name: "Đề và thời gian" })).getByText(
        "Đã khóa",
      ),
    ).toBeVisible();
    expect(within(card).queryByText("Đã khóa")).toBeNull();
    expect(within(card).getByText("Bài kiểm tra")).toBeVisible();
    expect(within(card).getByText("25%")).toBeVisible();
    expect(within(card).getByText("Trong điểm tổng kết của học kỳ")).toBeVisible();

    await user.click(within(card).getByRole("button", { name: "Sửa Sổ điểm" }));
    const dialog = await screen.findByRole("dialog", { name: "Sửa Sổ điểm" });
    const weight = within(dialog).getByRole("spinbutton", { name: "Trọng số" });
    expect(weight).toHaveAttribute("aria-valuenow", "25");
    await user.click(weight);
    await user.keyboard("{ArrowUp}");
    await user.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(calls.patches).toHaveLength(1));
    expect(calls.patches[0]).toEqual({
      testVersionId: a.testVersionId,
      targets: {
        classIds: a.targets.classes.map((c) => c.id),
        studentIds: [],
      },
      window: { opensAt: a.window.opensAt, closesAt: a.window.closesAt },
      durationMinutes: a.durationMinutes,
      maxAttempts: a.maxAttempts,
      shuffleQuestions: a.shuffleQuestions,
      shuffleOptions: a.shuffleOptions,
      review: a.review,
      integrity: a.integrity,
      studentNote: null,
      draft: false,
      gradebook: { category: "test", weight: 30 },
    });
    expect(await screen.findByText("Đã lưu Sổ điểm.")).toBeInTheDocument();
    expect(screen.queryByText(/Học viên thấy thay đổi ngay/)).toBeNull();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      within(screen.getByRole("region", { name: "Sổ điểm" })).getByText("30%"),
    ).toBeVisible();
  });

  it("says a weight of 0 is left out of the final grade", async () => {
    serveDetail(detailAssignment({ gradebook: { category: "homework", weight: 0 } }));
    renderDetail("settings");
    const card = await screen.findByRole("region", { name: "Sổ điểm" });
    expect(within(card).getByText("Bài tập")).toBeVisible();
    expect(within(card).getByText("0%")).toBeVisible();
    expect(within(card).getByText("Không tính vào điểm tổng kết")).toBeVisible();
  });

  it("keeps the dialog open with the server's message when the save is refused", async () => {
    serveDetail(detailAssignment(), { patchStatus: 409 });
    const user = renderDetail("settings");
    await user.click(await screen.findByRole("button", { name: "Sửa Sổ điểm" }));
    const dialog = await screen.findByRole("dialog", { name: "Sửa Sổ điểm" });
    await user.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));
    expect(
      await within(dialog).findByText("Bài đang mở nên không đổi được thời gian làm."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Sửa Sổ điểm" })).toBeInTheDocument();
  });
});

describe("the gradebook values", () => {
  it("default to a test of weight 10 and round-trip through the draft", () => {
    const draft = emptyDraft(new Date("2026-09-01T03:20:00Z"));
    expect(draft.gradebook).toEqual({ category: "test", weight: 10 });
    const a = detailAssignment({ gradebook: { category: "homework", weight: 35 } });
    expect(draftOf(a, []).gradebook).toEqual({ category: "homework", weight: 35 });
  });

  it("refuse a weight the contract does not take", () => {
    expect(gradebookSchema.safeParse({ category: "test", weight: 101 }).success).toBe(
      false,
    );
    expect(gradebookSchema.safeParse({ category: "test", weight: -5 }).success).toBe(
      false,
    );
    expect(gradebookSchema.safeParse({ category: "test", weight: 12.5 }).success).toBe(
      false,
    );
  });
});
