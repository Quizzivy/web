import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, Link, Outlet, RouterProvider } from "react-router";
import { usePagePreload } from "@/app/boot/preload";

function shown() {
  const load = vi.fn(() => Promise.resolve({ Component: () => <p>grades</p> }));
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <>
            <Link to="/grades">
              <span>Điểm số</span>
            </Link>
            <a href="https://example.com/grades">Ngoài</a>
            <button type="button">Nút</button>
            <Outlet />
          </>
        ),
        children: [{ path: "grades", lazy: load }],
      },
    ],
    { initialEntries: ["/"] },
  );
  function App() {
    usePagePreload(router);
    return <RouterProvider router={router} />;
  }
  render(<App />);
  return { load, router };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("fetching a page's code ahead", () => {
  it("starts when the link is pointed at, once, and shows nothing", () => {
    const { load, router } = shown();
    fireEvent.pointerOver(screen.getByText("Điểm số"));
    fireEvent.pointerOver(screen.getByRole("link", { name: "Điểm số" }));
    expect(load).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByText("grades")).toBeNull();
  });

  it("starts when the link takes focus", () => {
    const { load } = shown();
    act(() => screen.getByRole("link", { name: "Điểm số" }).focus());
    expect(load).toHaveBeenCalledOnce();
  });

  it("leaves other sites, buttons and a page already loaded alone", async () => {
    const { load, router } = shown();
    fireEvent.pointerOver(screen.getByRole("link", { name: "Ngoài" }));
    fireEvent.pointerOver(screen.getByRole("button", { name: "Nút" }));
    expect(load).not.toHaveBeenCalled();

    await act(() => router.navigate("/grades"));
    expect(load).toHaveBeenCalledOnce();
    fireEvent.pointerOver(screen.getByRole("link", { name: "Điểm số" }));
    expect(load).toHaveBeenCalledOnce();
  });

  it("does nothing offline, or for someone who spares data", () => {
    const { load } = shown();
    const link = screen.getByRole("link", { name: "Điểm số" });
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fireEvent.pointerOver(link);
    onLine.mockReturnValue(true);
    Object.defineProperty(navigator, "connection", {
      configurable: true,
      value: { saveData: true },
    });
    fireEvent.pointerOver(screen.getByRole("button", { name: "Nút" }));
    fireEvent.pointerOver(link);
    Reflect.deleteProperty(navigator, "connection");
    expect(load).not.toHaveBeenCalled();
  });
});
