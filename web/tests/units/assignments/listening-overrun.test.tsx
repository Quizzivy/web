import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { listeningMs } from "@/features/assignments/listening";
import i18n from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import {
  BASE,
  TEST_ID,
  VERSIONS,
  installWizardServer,
  renderWizard,
} from "@tests/support/assignmentWizard";
import {
  detailAssignment,
  renderDetail,
  serveDetail,
} from "@tests/support/assignmentDetail";

const NOW = "2026-09-01T00:00:00Z";
const SECTION = "018f0000-0000-7000-8000-000000000501";
const POLICY = {
  maxPlays: 1,
  allowSeek: false,
  allowPause: true,
  showTranscriptAfterSubmit: false,
};
const id = (n: number) =>
  `018f0000-0000-7000-8000-0000000006${String(n).padStart(2, "0")}`;

function file(n: number, minutes: number, kind: "audio" | "image" = "audio") {
  return {
    id: id(n),
    kind,
    url: `https://files.test/${n}`,
    mimeType: kind === "audio" ? ("audio/mpeg" as const) : ("image/png" as const),
    bytes: 1_000,
    durationMs: kind === "audio" ? minutes * 60_000 : null,
    originalFilename: `${n}`,
    createdAt: NOW,
  };
}

function question(n: number, media: ReturnType<typeof file> | null) {
  return {
    id: id(n),
    sectionId: SECTION,
    type: "short_answer" as const,
    prompt: "Listen.",
    points: 1,
    media,
    audio: media?.kind === "audio" ? POLICY : null,
  };
}

function listeningGroup(n: number, played: ReturnType<typeof file>, other = played) {
  return {
    id: id(n),
    sectionId: SECTION,
    title: "Part 1",
    questionIds: [],
    stimuli: [],
    recordings: [{ id: id(n + 1), assetId: played.id, policy: POLICY }],
    assets: played === other ? [played] : [played, other],
  };
}

const paper = (minutes: number[]) => ({
  version: 3,
  questions: minutes.map((each, index) => question(index, file(20 + index, each))),
  sections: [{ id: SECTION, title: "Listening", instructions: null }],
  groups: [],
});

function servePaper(...minutes: number[]) {
  const asked = vi.fn();
  server.use(
    http.get(`${BASE}/teacher/tests/:id/preview`, ({ request, params }) => {
      asked(params.id, new URL(request.url).searchParams.get("version"));
      return contractJson("/teacher/tests/{id}/preview", "get", 200, paper(minutes));
    }),
  );
  return asked;
}

const overrun = (listening: string, limit: string) =>
  `Các bản ghi âm của đề dài tổng cộng ${listening}, nhiều hơn ${limit} làm bài. Học viên sẽ hết giờ trước khi nghe xong.`;

describe("how long a paper's recordings last", () => {
  it("adds the questions' own and the groups', a file used twice once, and no image", () => {
    const shared = file(11, 5);
    expect(
      listeningMs({
        questions: [
          question(1, shared),
          question(2, shared),
          question(3, file(12, 0, "image")),
          question(4, null),
        ],
        groups: [
          listeningGroup(5, file(13, 20), file(14, 9)),
          listeningGroup(7, shared),
        ],
      }),
    ).toBe(25 * 60_000);
  });

  it("is nothing for a paper without recordings", () => {
    expect(listeningMs({ questions: [question(1, null)] })).toBe(0);
  });
});

describe("recordings longer than the time limit (T-V11.8)", () => {
  const version = VERSIONS[TEST_ID]!;
  const audioCount = version.audioCount;
  beforeEach(() => {
    installWizardServer();
    version.audioCount = 4;
  });
  afterEach(() => {
    version.audioCount = audioCount;
    void i18n.changeLanguage("vi");
  });

  async function pickTest(user: ReturnType<typeof userEvent.setup>) {
    renderWizard();
    await user.click(await screen.findByRole("radio", { name: /Unit 5 Reading/ }));
  }
  const aside = () =>
    within(screen.getByRole("complementary", { name: "Tóm tắt bài giao" }));

  it("are said beside the wizard once the test is picked, and at the time limit itself", async () => {
    const user = userEvent.setup();
    const asked = servePaper(30, 21.5);
    await pickTest(user);
    expect(await aside().findByText(overrun("52 phút", "45 phút"))).toBeVisible();
    expect(asked).toHaveBeenCalledExactlyOnceWith(TEST_ID, "3");

    await user.click(screen.getByRole("button", { name: /^Lịch/ }));
    expect(aside().queryByText(/bản ghi âm của đề/)).toBeNull();
    expect(screen.getByText(overrun("52 phút", "45 phút"))).toBeVisible();

    await user.click(screen.getByRole("button", { name: "60 phút" }));
    expect(screen.queryByText(/bản ghi âm của đề/)).toBeNull();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("are not said when they just fit, or without a time limit", async () => {
    const user = userEvent.setup();
    const asked = servePaper(45);
    await pickTest(user);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: /^Lịch/ }));
    expect(screen.queryByText(/bản ghi âm của đề/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "30 phút" }));
    expect(screen.getByText(overrun("45 phút", "30 phút"))).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Linh hoạt" }));
    expect(screen.queryByText(/bản ghi âm của đề/)).toBeNull();
  });

  it("never asks for the paper of a test without recordings", async () => {
    version.audioCount = 0;
    const user = userEvent.setup();
    const asked = servePaper(60);
    await pickTest(user);
    await user.click(screen.getByRole("button", { name: /^Lịch/ }));
    expect(asked).not.toHaveBeenCalled();
  });

  it("are said in the assignment's Test & timing dialog", async () => {
    useAuthStore.getState().setSession("token", teacherUser);
    serveDetail(
      detailAssignment({
        status: "scheduled",
        window: {
          opensAt: "2099-09-07T01:00:00Z",
          closesAt: "2099-09-09T14:00:00Z",
          closedAt: null,
        },
      }),
    );
    const asked = servePaper(40, 12);
    const user = renderDetail("settings");
    await user.click(
      await screen.findByRole("button", { name: "Sửa Đề và thời gian" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText(overrun("52 phút", "45 phút")),
    ).toBeVisible();
    expect(asked).toHaveBeenCalledExactlyOnceWith(TEST_ID, "3");
  });
});
