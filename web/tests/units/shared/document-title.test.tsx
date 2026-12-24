import { afterEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import "@/lib/i18n";

afterEach(() => {
  document.title = "";
});

describe("useDocumentTitle", () => {
  it("names the tab after the page and follows its name", () => {
    const { rerender } = renderHook(({ page }) => useDocumentTitle(page), {
      initialProps: { page: "Đăng nhập" },
    });
    expect(document.title).toBe("Đăng nhập · Quizzivy");
    rerender({ page: "Quên mật khẩu?" });
    expect(document.title).toBe("Quên mật khẩu? · Quizzivy");
  });

  it.each([undefined, null, ""])("is the product's name alone for %j", (page) => {
    document.title = "Trang trước · Quizzivy";
    renderHook(() => useDocumentTitle(page));
    expect(document.title).toBe("Quizzivy");
  });
});
