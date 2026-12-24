import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { asHost } from "@tests/support/host";
import "@/lib/i18n";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function renderForgot() {
  const { default: ForgotPasswordPage } =
    await import("@/features/auth/pages/ForgotPasswordPage");
  const { queryWrapper } = await import("@tests/support/queryWrapper");
  // The modules are fresh, i18n's included: the route awaits its strings, so does the test.
  const { loadSurface } = await import("@/lib/i18n");
  await loadSurface("auth");
  const router = createMemoryRouter(
    [
      { path: "/forgot-password", element: <ForgotPasswordPage /> },
      { path: "/login", element: <p>sign in</p> },
    ],
    { initialEntries: ["/forgot-password"] },
  );
  render(<RouterProvider router={router} />, { wrapper: queryWrapper() });
}

describe("/forgot-password", () => {
  it("explains who resets a password and leads back to sign in", async () => {
    await renderForgot();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Quên mật khẩu?",
    );
    expect(
      screen.getByText(/Giáo viên hoặc trung tâm có thể đặt lại/),
    ).toBeInTheDocument();
    expect(screen.getByText("Bạn đăng ký bằng Google?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Quay lại đăng nhập" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("hides the front desk until the centre's details are configured", async () => {
    await renderForgot();
    expect(screen.queryByText("Quầy lễ tân")).toBeNull();
  });

  it("shows the front desk as the centre wrote it", async () => {
    vi.stubEnv("VITE_ORG_FRONT_DESK_PHONE", "028 3812 4567");
    vi.stubEnv("VITE_ORG_FRONT_DESK_HOURS", "T2–T7, 8:00–20:00");
    await renderForgot();
    expect(screen.getByText("Quầy lễ tân")).toBeInTheDocument();
    expect(screen.getByText("Quầy lễ tân").closest("li")).toHaveTextContent(
      "Quầy lễ tân · 028 3812 4567 · T2–T7, 8:00–20:00",
    );
  });

  it("makes the front desk's number one a phone dials (T-R11.23)", async () => {
    vi.stubEnv("VITE_ORG_FRONT_DESK_PHONE", "028 3812 4567");
    await renderForgot();
    expect(screen.getByRole("link", { name: "028 3812 4567" })).toHaveAttribute(
      "href",
      "tel:02838124567",
    );
  });

  it("speaks to staff on the staff host, and not to students (T-R11.23)", async () => {
    asHost("staff");
    await renderForgot();
    expect(
      screen.getByText(/Quản trị viên của trung tâm có thể đặt lại mật khẩu/),
    ).toBeInTheDocument();
    expect(screen.getByText("Bạn đăng nhập bằng Google?")).toBeInTheDocument();
    expect(
      screen.getByText("Cần hỗ trợ đăng nhập? Hãy hỏi quản trị viên của trung tâm."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/giáo viên/i)).toBeNull();
    expect(screen.queryByText(/đăng ký/)).toBeNull();
  });
});
