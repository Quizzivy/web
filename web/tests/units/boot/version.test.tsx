import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createMemoryRouter, type DataRouter } from "react-router";
import { http, HttpResponse } from "msw";
import { appBuild, fetchLatestBuild, useVersionWatch } from "@/app/boot/version";
import { useAppState } from "@/stores/appState";
import { server } from "@tests/support/server";

function published(build: string) {
  server.use(
    http.get("*/version.json", () => HttpResponse.json({ build, version: "0.7.0" })),
  );
}

function watched(): DataRouter {
  const router = createMemoryRouter(
    [
      { path: "/", element: null },
      { path: "/classes", element: null },
      { path: "/attempts/:id", handle: { focus: true }, element: null },
    ],
    { initialEntries: ["/"] },
  );
  renderHook(() => useVersionWatch(router));
  return router;
}

function becomeVisible() {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  useAppState.setState({ overlay: { kind: "none" }, updateReady: false });
});

describe("reading /version.json", () => {
  it("returns the build it names", async () => {
    published("abc123");
    expect(await fetchLatestBuild()).toBe("abc123");
  });

  it("ignores the SPA fallback's HTML where no file was published", async () => {
    server.use(
      http.get(
        "*/version.json",
        () =>
          new HttpResponse("<!doctype html>", {
            headers: { "Content-Type": "text/html" },
          }),
      ),
    );
    expect(await fetchLatestBuild()).toBeNull();
  });

  it("ignores a network failure", async () => {
    server.use(http.get("*/version.json", () => HttpResponse.error()));
    expect(await fetchLatestBuild()).toBeNull();
  });
});

describe("watching for a newer deploy", () => {
  it("offers the update at the next navigation, never on a focus route", async () => {
    published("a-newer-build");
    const router = watched();
    becomeVisible();
    await waitFor(() => expect(useAppState.getState().updateReady).toBe(true));
    expect(useAppState.getState().overlay.kind).toBe("none");

    await act(() => router.navigate("/attempts/a1"));
    expect(useAppState.getState().overlay.kind).toBe("none");

    await act(() => router.navigate("/classes"));
    expect(useAppState.getState().overlay.kind).toBe("update");
  });

  it("stays quiet when the published build is this one", async () => {
    let asked = false;
    server.use(
      http.get("*/version.json", () => {
        asked = true;
        return HttpResponse.json({ build: appBuild, version: "0.7.0" });
      }),
    );
    const router = watched();
    becomeVisible();
    await waitFor(() => expect(asked).toBe(true));
    await act(() => router.navigate("/classes"));

    expect(useAppState.getState().updateReady).toBe(false);
    expect(useAppState.getState().overlay.kind).toBe("none");
  });

  it("asks for a newer build when code fails to load, and covers nothing meanwhile", async () => {
    published("a-newer-build");
    const router = watched();
    await act(() => router.navigate("/attempts/a1"));
    act(() => {
      window.dispatchEvent(new Event("vite:preloadError"));
    });
    await waitFor(() => expect(useAppState.getState().updateReady).toBe(true));
    expect(useAppState.getState().overlay.kind).toBe("none");
  });

  it("takes a lost connection for what it is, not for a newer build", async () => {
    let asked = 0;
    server.use(
      http.get("*/version.json", () => {
        asked += 1;
        return HttpResponse.error();
      }),
    );
    const router = watched();
    act(() => {
      window.dispatchEvent(new Event("vite:preloadError"));
    });
    await waitFor(() => expect(asked).toBe(1));
    await act(() => router.navigate("/classes"));

    expect(useAppState.getState().updateReady).toBe(false);
    expect(useAppState.getState().overlay.kind).toBe("none");
  });
});
