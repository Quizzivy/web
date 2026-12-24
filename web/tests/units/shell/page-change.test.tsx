import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider, useMatches } from "react-router";
import { NavigationLine } from "@/layouts/NavigationLine";
import { useNextPath } from "@/layouts/useNextPath";
import { usePageScroll } from "@/layouts/usePageScroll";

/** The height of the scroller's content, which jsdom does not lay out. */
let height = 0;

function Shell() {
  const main = useRef<HTMLElement>(null);
  usePageScroll(main, useMatches().at(-1)?.id);
  return (
    <>
      <p data-testid="next">{useNextPath()}</p>
      <NavigationLine page="Đề thi" />
      <main ref={main} tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}

function shown() {
  let arrive = () => {};
  const code = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: "/", element: <p>list</p> },
          { path: "/detail", element: <p>detail</p> },
          {
            path: "/slow",
            lazy: async () => {
              await code;
              return { Component: () => <p>slow</p> };
            },
          },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  const main = screen.getByRole("main");
  let top = 0;
  Object.defineProperties(main, {
    scrollHeight: { get: () => height },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, height - 100));
      },
    },
  });
  const scrollTo = (value: number) =>
    act(() => {
      main.scrollTop = value;
      main.dispatchEvent(new Event("scroll"));
    });
  return { router, main, scrollTo, arrive: () => act(async () => arrive()) };
}

beforeEach(() => {
  height = 2_000;
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("while a page's code is on its way", () => {
  it("lights the destination at once and shows the line after 150 ms", async () => {
    const { router, arrive } = shown();
    act(() => void router.navigate("/slow"));
    expect(screen.getByTestId("next")).toHaveTextContent("/slow");
    expect(screen.getByText("list")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(149));
    expect(screen.queryByRole("progressbar")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(
      screen.getByRole("progressbar", { name: "Đang mở Đề thi" }),
    ).toBeInTheDocument();

    await arrive();
    expect(screen.getByText("slow")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows no line for a page that is already here", async () => {
    const { router } = shown();
    await act(() => router.navigate("/detail"));
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

describe("where a page stands", () => {
  it("opens a page at the top and returns to the place it was left", async () => {
    const { router, main, scrollTo } = shown();
    scrollTo(1_200);
    await act(() => router.navigate("/detail"));
    expect(main.scrollTop).toBe(0);
    scrollTo(300);

    await act(() => router.navigate(-1));
    expect(main.scrollTop).toBe(1_200);
    await act(() => router.navigate(1));
    expect(main.scrollTop).toBe(300);
  });

  it("waits for a list that is still loading", async () => {
    const { router, main, scrollTo } = shown();
    scrollTo(1_200);
    await act(() => router.navigate("/detail"));

    height = 400;
    await act(() => router.navigate(-1));
    expect(main.scrollTop).toBe(300);
    height = 2_000;
    act(() => vi.advanceTimersByTime(50));
    expect(main.scrollTop).toBe(1_200);
  });

  it("gives way to the reader", async () => {
    const { router, main, scrollTo } = shown();
    scrollTo(1_200);
    await act(() => router.navigate("/detail"));

    height = 400;
    await act(() => router.navigate(-1));
    act(() => {
      main.dispatchEvent(new Event("wheel"));
    });
    scrollTo(50);
    height = 2_000;
    act(() => vi.advanceTimersByTime(50));
    expect(main.scrollTop).toBe(50);
  });

  it("keeps the place when only the address's parameters change", async () => {
    const { router, main, scrollTo } = shown();
    scrollTo(700);
    await act(() => router.navigate("/?q=a", { replace: true }));
    expect(main.scrollTop).toBe(700);
    await act(() => router.navigate("/detail"));
    await act(() => router.navigate(-1));
    expect(main.scrollTop).toBe(700);
  });
});
