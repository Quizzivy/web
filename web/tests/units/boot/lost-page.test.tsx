import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, Outlet, RouterProvider } from "react-router";
import { http, HttpResponse } from "msw";
import { appBuild } from "@/app/boot/version";
import { ErrorBoundary } from "@/app/ErrorBoundary";
import { lazyPage, lazyScreen } from "@/app/lazyPage";
import { PageBoundary } from "@/app/PageBoundary";
import { ApiError } from "@/lib/api/errors";
import { useAppState } from "@/stores/appState";
import { useAuthStore } from "@/stores/auth";
import { studentUser } from "@tests/support/fixtures";
import { queryWrapper } from "@tests/support/queryWrapper";
import { server } from "@tests/support/server";

/** code is a page's chunk: each call of it answers as the next of `answers` says, the last one for good. */
function code(...answers: ("lost" | "here")[]) {
  return vi.fn(() => {
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    return answer === "here"
      ? Promise.resolve({ default: () => <h1>Điểm số</h1> })
      : Promise.reject(new TypeError("Failed to fetch dynamically imported module: x"));
  });
}

function published(build: string | null) {
  server.use(
    http.get("*/version.json", () =>
      build === null ? HttpResponse.error() : HttpResponse.json({ build }),
    ),
  );
}

function online(is: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(is);
  act(() => {
    window.dispatchEvent(new Event(is ? "online" : "offline"));
  });
}

function open(
  load: ReturnType<typeof code>,
  make: typeof lazyPage = lazyPage,
  thrown?: Error,
) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        ErrorBoundary,
        element: (
          <>
            <nav>
              <Link to="/">Trang chủ</Link>
              <Link to="/grades">Điểm</Link>
            </nav>
            <Outlet />
          </>
        ),
        children: [
          {
            ErrorBoundary: PageBoundary,
            children: [
              { index: true, element: <p>home</p> },
              { path: "grades", lazy: make(load) },
              {
                path: "broken",
                Component: () => {
                  throw thrown!;
                },
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />, { wrapper: queryWrapper() });
  return router;
}

const reload = vi.fn();

beforeEach(() => {
  useAppState.setState({ overlay: { kind: "none" }, updateReady: false });
  useAuthStore.setState({ user: studentUser });
  reload.mockReset();
  vi.stubGlobal("location", Object.assign(Object.create(window.location), { reload }));
});
afterEach(() => {
  useAuthStore.setState({ user: null });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a page whose code does not arrive", () => {
  it("says the connection is lost inside the app, and claims no update", async () => {
    published(null);
    online(false);
    const router = open(code("lost"));
    await act(() => router.navigate("/grades"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Mất kết nối");
    expect(screen.getByRole("link", { name: "Trang chủ" })).toBeInTheDocument();
    await act(() => router.navigate("/"));
    expect(screen.getByText("home")).toBeInTheDocument();
    expect(useAppState.getState()).toMatchObject({
      updateReady: false,
      overlay: { kind: "none" },
    });
  });

  it("opens by itself once the browser is back online, and stays open", async () => {
    published(null);
    online(false);
    const load = code("lost", "here");
    const router = open(load);
    await act(() => router.navigate("/grades"));
    await screen.findByRole("alert");

    online(true);
    expect(await screen.findByRole("heading", { name: "Điểm số" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();

    await act(() => router.navigate("/"));
    await act(() => router.navigate("/grades"));
    expect(screen.getByRole("heading", { name: "Điểm số" })).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it("opens on Try again", async () => {
    published(null);
    const router = open(code("lost", "lost", "here"));
    await act(() => router.navigate("/grades"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Chưa mở được trang này",
    );

    const again = () => screen.getByRole("button", { name: "Thử lại" });
    await userEvent.click(again());
    await waitFor(() => expect(again()).toBeEnabled());
    await userEvent.click(again());
    expect(await screen.findByRole("heading", { name: "Điểm số" })).toBeInTheDocument();
  });

  it("reloads when the server answers but the browser keeps the failure", async () => {
    published(appBuild);
    const router = open(code("lost"));
    await act(() => router.navigate("/grades"));
    await screen.findByRole("alert");
    expect(reload).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it("offers the update at once when the code is gone with a newer build", async () => {
    published("a-newer-build");
    const router = open(code("lost"));
    await act(() => router.navigate("/grades"));
    await waitFor(() =>
      expect(useAppState.getState().overlay).toEqual({ kind: "update" }),
    );
  });

  it("is a screen of its own where the page has no console", async () => {
    published(null);
    const router = open(code("lost", "here"), lazyScreen);
    await act(() => router.navigate("/grades"));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Chưa mở được trang này" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("heading", { name: "Điểm số" })).toBeInTheDocument();
  });
});

describe("a page that throws inside a console", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("keeps the console when a part of the page lost its code", async () => {
    published(null);
    const router = open(
      code("here"),
      lazyPage,
      new TypeError("Failed to fetch dynamically imported module: y"),
    );
    await act(() => router.navigate("/broken"));
    expect(screen.getByRole("alert")).toHaveTextContent("Chưa mở được trang này");
    expect(screen.getByRole("link", { name: "Điểm" })).toBeInTheDocument();
  });

  it("keeps the console when what it reads is not there, and offers no retry", async () => {
    const router = open(
      code("here"),
      lazyPage,
      new ApiError({ status: 404, code: "NOT_FOUND", message: "" }),
    );
    await act(() => router.navigate("/broken"));
    expect(
      screen.getByRole("heading", { name: "Không tìm thấy nội dung này" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Về trang chủ" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.getByRole("link", { name: "Điểm" })).toBeInTheDocument();
  });

  it("leaves any other failure to the unexpected-error page", async () => {
    const router = open(code("here"), lazyPage, new Error("boom"));
    await act(() => router.navigate("/broken"));
    expect(
      await screen.findByRole("heading", { name: "Đã xảy ra lỗi" }),
    ).toBeInTheDocument();
  });
});
