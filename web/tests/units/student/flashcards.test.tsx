import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { matchRoutes } from "react-router";
import { routesFor } from "@/app/router";
import FlashcardsPage from "@/features/learn/pages/FlashcardsPage";
import StudentLayout from "@/layouts/StudentLayout";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { assertContractRequest, contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { BASE, renderAt } from "./support";

const flags = vi.hoisted(() => ({
  notifications: false,
  messages: false,
  schedule: true,
  grades: true,
  learn: true,
}));
vi.mock("@/app/modules", () => ({ modules: flags }));

/** The page's now: Thursday 25 September 2025, 20:15 in Ho Chi Minh City. */
const NOW = new Date("2025-09-25T13:15:00Z");

const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;

const word = (n: number, term: string, over: Record<string, unknown> = {}) => ({
  wordId: id(`a${n}`),
  term,
  partOfSpeech: "noun",
  meaning: `nghĩa của ${term}`,
  example: null,
  audioAssetId: null,
  isNew: false,
  intervals: { hard: 4, good: 8, easy: 10 },
  ...over,
});

const SUSTAINABLE = word(1, "sustainable", {
  partOfSpeech: "adjective",
  meaning: "bền vững",
  example: "Cities need more sustainable ways to travel.",
  isNew: true,
  intervals: { hard: 1, good: 3, easy: 7 },
});
const WORDS = [
  SUSTAINABLE,
  word(2, "itinerary"),
  word(3, "habitat"),
  word(4, "drought"),
  word(5, "species"),
];

const NONE = { total: 0, review: 0, new: 0 };

function home(over: Record<string, unknown> = {}) {
  return {
    dueToday: NONE,
    minutes: 0,
    nextDue: { on: "2025-09-26", count: 9 },
    lists: [],
    streak: {
      current: 5,
      week: Array.from({ length: 7 }, (_, i) => ({
        date: `2025-09-${22 + i}`,
        practised: i < 4,
      })),
    },
    ...over,
  };
}

type Posted = {
  reviewId: string;
  wordId: string;
  grade: string;
  lessonId?: string;
};

/** serve answers a session's reads and keeps what it was asked and sent. */
function serve(
  session: () => unknown = () => ({ cards: WORDS, remaining: 0 }),
  after: () => unknown = () => home(),
) {
  const seen = {
    reads: [] as string[],
    posts: [] as Posted[],
    keepalive: [] as boolean[],
    failures: 0,
  };
  server.use(
    http.get(`${BASE}/app/flashcards/session`, async ({ request }) => {
      seen.reads.push(new URL(request.url).search);
      const body = session();
      if (body === "wait") await delay("infinite");
      if (body === "fail")
        return HttpResponse.json(
          { error: { code: "INTERNAL", message: "boom", requestId: "req-1" } },
          { status: 500 },
        );
      if (body === "gone")
        return contractJson("/app/flashcards/session", "get", 404, {
          error: {
            code: "NOT_FOUND",
            message: "Không tìm thấy.",
            requestId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
          },
        });
      return contractJson("/app/flashcards/session", "get", 200, body);
    }),
    http.get(`${BASE}/app/flashcards`, () =>
      contractJson("/app/flashcards", "get", 200, after()),
    ),
    http.post(`${BASE}/app/flashcards/reviews`, async ({ request }) => {
      const body = (await request.json()) as Posted;
      assertContractRequest("/app/flashcards/reviews", "post", body);
      seen.posts.push(body);
      seen.keepalive.push(request.keepalive);
      if (seen.failures > 0) {
        seen.failures -= 1;
        return HttpResponse.error();
      }
      return contractJson("/app/flashcards/reviews", "post", 200, {
        dueAt: "2025-09-28T13:15:00Z",
        intervalDays: 3,
        known: false,
      });
    }),
  );
  return seen;
}

const show = (path = "/learn/flashcards") =>
  renderAt(path, [
    {
      element: <StudentLayout />,
      children: [
        {
          path: "/learn/flashcards",
          handle: {
            detail: { titleKey: "student.flashcards.title", back: "/learn" },
          },
          element: <FlashcardsPage />,
        },
        { path: "/learn", element: <p>learn</p> },
        { path: "/learn/lessons/:id", element: <p>lesson</p> },
      ],
    },
  ]);

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const card = (term: string) => screen.findByRole("region", { name: term });

/** grade turns the card on screen and gives it the grade of `key`. */
function grade(key: "1" | "2" | "3" | "4") {
  fireEvent.click(button("Xem nghĩa"));
  press(key);
}

beforeEach(() => {
  viewport("desktop");
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAuthStore.getState().clearSession();
  await setLocale("vi");
});

describe("A flashcards session", () => {
  it("shows the word first, and its meaning and the grades once turned", async () => {
    serve();
    show();

    const first = await card("sustainable");
    expect(first).toHaveTextContent("Từ mới");
    expect(first).toHaveTextContent("tính từ");
    expect(first).not.toHaveTextContent("bền vững");
    expect(screen.getByText("Còn 5 từ")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Nhớ/ })).not.toBeInTheDocument();

    await user().click(button("Xem nghĩa"));
    expect(first).toHaveTextContent("bền vững");
    expect(first).toHaveTextContent("“Cities need more sustainable ways to travel.”");
    expect(screen.getByText("bền vững").closest("[aria-live]")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(screen.getByText("Bạn nhớ từ này thế nào?")).toHaveFocus();
    expect(
      screen
        .getAllByRole("button", { name: /, / })
        .map((each) => each.getAttribute("aria-label")),
    ).toEqual(["Quên, 1 phút", "Khó, 1 ngày", "Nhớ, 3 ngày", "Dễ, 7 ngày"]);
  });

  it("turns with Space and grades with 1 to 4, only once turned", async () => {
    const seen = serve();
    show();
    await card("sustainable");

    press("3");
    expect(screen.getByText("Còn 5 từ")).toBeInTheDocument();
    press(" ");
    expect(screen.getByText("bền vững")).toBeInTheDocument();
    press("3");
    expect(await card("itinerary")).not.toHaveTextContent("nghĩa của itinerary");
    expect(button("Xem nghĩa")).toHaveFocus();

    for (const key of ["1", "2", "4"] as const) grade(key);
    await waitFor(() =>
      expect(seen.posts.map((post) => post.grade)).toEqual(["good", "again", "hard"]),
    );
    expect(seen.posts.map((post) => post.wordId)).toEqual(
      WORDS.slice(0, 3).map((each) => each.wordId),
    );
  });

  it("leaves the keys of a field and of a key held with another alone", async () => {
    serve();
    show();
    await card("sustainable");

    fireEvent.keyDown(document.body, { key: " ", ctrlKey: true });
    fireEvent.keyDown(document.body, { key: " ", repeat: true });
    const field = document.createElement("input");
    document.body.append(field);
    fireEvent.keyDown(field, { key: " " });
    field.remove();
    expect(screen.queryByText("bền vững")).not.toBeInTheDocument();
  });

  it("brings a forgotten word back three cards later, and does not count it done", async () => {
    serve();
    show();
    await card("sustainable");

    grade("1");
    expect(screen.getByText("Còn 5 từ")).toBeInTheDocument();
    for (const term of ["itinerary", "habitat", "drought"]) {
      expect(await card(term)).toBeInTheDocument();
      grade("3");
    }
    const again = await card("sustainable");
    expect(again).not.toHaveTextContent("Từ mới");
    expect(screen.getByText("Còn 2 từ")).toBeInTheDocument();
    fireEvent.click(button("Xem nghĩa"));
    expect(button("Dễ, 7 ngày")).toBeInTheDocument();
  });

  it("takes the last grade back without sending it, and shows the card turned", async () => {
    const seen = serve();
    show();
    await card("sustainable");
    expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();

    grade("4");
    await card("itinerary");
    await user().click(button("Hoàn tác"));
    expect(await card("sustainable")).toHaveTextContent("bền vững");
    expect(screen.getByText("Còn 5 từ")).toBeInTheDocument();
    expect(screen.getByText("Bạn nhớ từ này thế nào?")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();

    press("1");
    await card("itinerary");
    press("z");
    expect(await card("sustainable")).toBeInTheDocument();
    press("2");
    grade("3");
    await waitFor(() => expect(seen.posts).toHaveLength(1));
    expect(seen.posts[0]).toMatchObject({ grade: "hard" });
  });

  it("sends the held grade when the page is hidden, and it can no longer be undone", async () => {
    const seen = serve();
    show();
    await card("sustainable");
    grade("3");
    await card("itinerary");
    expect(seen.posts).toHaveLength(0);

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(seen.posts).toHaveLength(1));
    expect(seen.keepalive).toEqual([true]);
    expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();
  });

  it("sends the held grade when the student leaves the session", async () => {
    const seen = serve();
    show();
    await card("sustainable");
    grade("3");
    await user().click(screen.getByRole("link", { name: "Thoát ôn từ" }));
    expect(await screen.findByText("learn")).toBeInTheDocument();
    await waitFor(() => expect(seen.posts).toHaveLength(1));
  });

  it("says a grade is not saved yet, tries it again as it was, and waits with the end", async () => {
    const seen = serve(() => ({ cards: WORDS.slice(0, 1), remaining: 0 }));
    seen.failures = 1;
    show();
    await card("sustainable");
    grade("3");

    expect(await screen.findByText("Chưa lưu được. Đang thử lại.")).toBeInTheDocument();
    expect(screen.queryByText("Xong từ của hôm nay")).not.toBeInTheDocument();
    expect(
      await screen.findByRole(
        "heading",
        { name: "Xong từ của hôm nay" },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(seen.posts).toHaveLength(2);
    expect(seen.posts[1]).toEqual(seen.posts[0]);
  });

  it("ends with what was practised, the words forgotten and the next review", async () => {
    serve(() => ({ cards: WORDS.slice(0, 2), remaining: 0 }));
    show();
    await card("sustainable");
    grade("1");
    grade("3");
    grade("3");

    expect(
      await screen.findByRole("heading", { name: "Xong từ của hôm nay" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Bạn đã ôn 2 từ. Lần ôn tới: ngày mai, 9 từ. Bạn đã ôn 5 ngày liền.",
      ),
    ).toBeInTheDocument();
    const forgotten = within(screen.getByRole("region", { name: "Từ bạn vừa quên" }));
    expect(forgotten.getAllByRole("listitem").map((each) => each.textContent)).toEqual([
      "sustainable bền vững",
    ]);
    expect(screen.getByRole("link", { name: "Về Học tập" })).toHaveAttribute(
      "href",
      "/learn",
    );
  });

  it("goes on with the words that did not fit", async () => {
    let read = 0;
    const seen = serve(
      () =>
        (read += 1) === 1
          ? { cards: WORDS.slice(0, 1), remaining: 64 }
          : { cards: WORDS.slice(1), remaining: 0 },
      () => home({ dueToday: { total: 64, review: 64, new: 0 }, nextDue: null }),
    );
    show();
    await card("sustainable");
    grade("3");

    expect(
      await screen.findByRole("heading", { name: "Xong 1 từ" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Hôm nay còn 64 từ. Bạn có thể ôn tiếp ngay hoặc để lúc khác trong ngày.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Để lúc khác" })).toBeInTheDocument();
    await user().click(button("Ôn tiếp 50 từ"));
    expect(await card("itinerary")).toBeInTheDocument();
    expect(seen.reads).toHaveLength(2);
  });

  it("offers the other lists' words after one list", async () => {
    const seen = serve(
      () => ({ cards: WORDS.slice(0, 1), remaining: 0 }),
      () => home({ dueToday: { total: 4, review: 4, new: 0 }, nextDue: null }),
    );
    show(`/learn/flashcards?list=${id("b1")}`);
    await card("sustainable");
    expect(seen.reads).toEqual([`?listId=${id("b1")}`]);
    grade("3");

    expect(await screen.findByRole("link", { name: "Ôn tiếp 4 từ" })).toHaveAttribute(
      "href",
      "/learn/flashcards",
    );
  });

  it("belongs to its lesson when it came from one", async () => {
    viewport("phone");
    const seen = serve(() => ({ cards: WORDS.slice(0, 1), remaining: 0 }));
    const lesson = id("e1");
    show(`/learn/flashcards?lesson=${lesson}`);
    await card("sustainable");
    expect(seen.reads).toEqual([`?lessonId=${lesson}`]);
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      `/learn/lessons/${lesson}`,
    );
    expect(screen.queryByRole("link", { name: "Thoát ôn từ" })).not.toBeInTheDocument();
    expect(screen.queryByText("Nhấn phím cách để xem nghĩa")).not.toBeInTheDocument();
    fireEvent.click(button("Xem nghĩa"));
    fireEvent.click(button("Nhớ, 3 ngày"));

    expect(await screen.findByRole("link", { name: "Về bài học" })).toHaveAttribute(
      "href",
      `/learn/lessons/${lesson}`,
    );
    expect(seen.posts[0]).toMatchObject({ lessonId: lesson, grade: "good" });
  });

  it("goes back to Learn from a phone's header", async () => {
    viewport("phone");
    serve();
    show();
    await card("sustainable");
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      "/learn",
    );
  });

  it("says when nothing is due, and when words are next", async () => {
    serve(() => ({ cards: [], remaining: 0 }));
    show();
    expect(await screen.findByText("Không có từ nào đến hạn")).toBeInTheDocument();
    expect(await screen.findByText("Lần ôn tới: ngày mai, 9 từ.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Về Học tập" })).toBeInTheDocument();
  });

  it("waits, then offers another try when the words cannot be read", async () => {
    let body: unknown = "fail";
    serve(() => body);
    show();
    expect(screen.getByRole("status", { name: "Đang tải…" })).toBeInTheDocument();
    expect(await screen.findByText("Không tải được từ")).toBeInTheDocument();
    body = { cards: WORDS, remaining: 0 };
    await user().click(button("Thử lại"));
    expect(await card("sustainable")).toBeInTheDocument();
  });

  it("says a list taken away is no longer open", async () => {
    serve(() => "gone");
    show(`/learn/flashcards?list=${id("b1")}`);
    expect(await screen.findByText("Không mở được các từ này")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
  });

  it("animates nothing for a student who asked for no motion", async () => {
    serve();
    show();
    await card("sustainable");
    press(" ");
    for (const element of document.querySelectorAll("main [class*=animate-in]"))
      for (const name of element.classList)
        if (name.includes("animate-in")) expect(name).toMatch(/^motion-safe:/);
    expect(document.querySelector("main [class*=animate-in]")).not.toBeNull();
  });

  it("is a detail route of the student's host", () => {
    const match = matchRoutes(routesFor("student"), "/learn/flashcards")!.at(-1)!;
    expect(match.route.handle).toEqual({
      detail: { titleKey: "student.flashcards.title", back: "/learn" },
    });
  });
});

describe("Listening to a word", () => {
  const ASSET = id("f1");
  const URL_ = "https://media.example.com/word.mp3?sig=1";

  function voice() {
    const speak = vi.fn<(words: { text: string; lang: string }) => void>();
    vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn() });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    return speak;
  }

  function recording(status: 200 | 403 = 200) {
    server.use(
      http.get(`${BASE}/app/media/${ASSET}/url`, () =>
        status === 200
          ? contractJson("/app/media/{assetId}/url", "get", 200, {
              url: URL_,
              expiresAt: "2025-09-25T13:25:00Z",
            })
          : contractJson("/app/media/{assetId}/url", "get", 403, {
              error: {
                code: "FORBIDDEN",
                message: "Không được phép.",
                requestId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
              },
            }),
      ),
    );
    return serve(() => ({
      cards: [{ ...SUSTAINABLE, audioAssetId: ASSET }],
      remaining: 0,
    }));
  }

  it("is not offered without a recording or a voice", async () => {
    serve();
    show();
    await card("sustainable");
    expect(screen.queryByRole("button", { name: /^Nghe/ })).not.toBeInTheDocument();
  });

  it("uses the browser's voice for a word with no recording, on both sides and with R", async () => {
    const speak = voice();
    serve();
    show();
    await card("sustainable");

    await user().click(button("Nghe “sustainable”"));
    press(" ");
    fireEvent.keyDown(document.body, { key: " " });
    fireEvent.keyDown(document.body, { key: "r" });
    expect(speak.mock.calls.map(([words]) => [words.text, words.lang])).toEqual([
      ["sustainable", "en-US"],
      ["sustainable", "en-US"],
    ]);
    expect(button("Nghe “sustainable”")).toBeInTheDocument();
  });

  it("plays the recording in the press's own tick", async () => {
    const speak = voice();
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    recording();
    show();
    await card("sustainable");
    await waitFor(() => expect(button("Nghe “sustainable”")).toBeEnabled());
    expect(document.querySelector("audio")).toHaveAttribute("src", URL_);

    fireEvent.click(button("Nghe “sustainable”"));
    expect(play).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();
  });

  it("falls back to the voice when the recording cannot be had", async () => {
    const speak = voice();
    recording(403);
    show();
    await card("sustainable");
    await waitFor(() => expect(button("Nghe “sustainable”")).toBeEnabled());
    fireEvent.click(button("Nghe “sustainable”"));
    expect(speak).toHaveBeenCalledTimes(1);
  });
});
