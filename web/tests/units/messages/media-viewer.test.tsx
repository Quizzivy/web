import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LinkCache } from "@/features/messages/attachmentLinks";
import { MediaProvider } from "@/features/messages/components/MediaProvider";
import { MessageBubble } from "@/features/messages/components/MessageBubble";
import { nextZoom, type MediaFile } from "@/features/messages/media";
import type { components } from "@/lib/api/schema";
import { GUIDE, uid } from "./support";

/** The viewer is a lazy chunk: under a loaded CI runner it opens past the default second. */
const LAZY = { timeout: 5_000 };

type Attachment = components["schemas"]["MessageAttachment"];

const pdf = vi.hoisted(() => ({ fail: false, opened: 0 }));
vi.mock("@/features/messages/pdf", () => ({
  openPdf: () => ({
    promise:
      ++pdf.opened && pdf.fail
        ? Promise.reject(new Error("PasswordException"))
        : Promise.resolve({
            numPages: 3,
            getPage: () =>
              Promise.resolve({ getViewport: () => ({ width: 600, height: 840 }) }),
          }),
    destroy: () => Promise.resolve(),
  }),
  drawPage: () => ({ height: 840, done: Promise.resolve(), cancel: () => {} }),
}));

function picture(n: number, filename: string): Attachment {
  return {
    id: uid(800 + n),
    filename,
    bytes: 1_000_000 + n,
    preview: { width: 640, height: 480 },
    mimeType: "image/jpeg",
  };
}

const BOARD = picture(1, "Bảng 16-12.jpg");
const CHART = picture(2, "Task 1 - bảo tàng.jpg");
const CARD = picture(3, "Thẻ Part 2.jpg");

const links: LinkCache = {
  get: (id, variant) => Promise.resolve(`https://r2.test/${variant}/${id}`),
  renew: (id, variant) => Promise.resolve(`https://r2.test/${variant}/${id}/again`),
};

function sent(attachment: Attachment, minute: number): MediaFile {
  return {
    attachment,
    sender: { name: "Phan Minh Đức", avatarUrl: null },
    at: new Date(Date.UTC(2026, 11, 17, 14, 40 + minute)).toISOString(),
  };
}

const FILES = [sent(BOARD, 0), sent(CHART, 1), sent(CARD, 2), sent(GUIDE, 3)];

let download: ReturnType<typeof vi.fn<(attachment: Attachment) => void>>;

function renderThread() {
  return render(
    <MediaProvider links={links} download={download} downloading={null} files={FILES}>
      {FILES.map((f) => (
        <MessageBubble
          key={f.attachment.id}
          mine={false}
          body={null}
          attachment={f.attachment}
          time="21:40"
        />
      ))}
    </MediaProvider>,
  );
}

async function openChart() {
  renderThread();
  const opener = screen.getByRole("button", { name: "Xem ảnh Task 1 - bảo tàng.jpg" });
  await userEvent.click(opener);
  const dialog = await screen.findByRole("dialog", {}, LAZY);
  return { opener, dialog };
}

function count(dialog: HTMLElement) {
  return dialog.querySelector('[data-slot="viewer-count"]')!.textContent;
}

function zoom(dialog: HTMLElement) {
  return within(dialog).getByRole("button", { name: "Vừa màn hình" }).textContent;
}

beforeEach(() => {
  download = vi.fn<(attachment: Attachment) => void>();
  pdf.fail = false;
  pdf.opened = 0;
});

describe("the picture viewer (DG-234)", () => {
  it("opens on the picture clicked, at its place among the thread's pictures, named for a screen reader", async () => {
    const { dialog } = await openChart();
    expect(dialog).toHaveAccessibleName("Task 1 - bảo tàng.jpg, ảnh 2 trên 3");
    expect(count(dialog)).toBe("2 / 3");
    expect(dialog.querySelector('[data-slot="viewer-count"]')).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(within(dialog).getByText("Task 1 - bảo tàng.jpg")).toBeInTheDocument();
    expect(within(dialog).getByText(/^Phan Minh Đức · /)).toBeInTheDocument();
    const shown = within(dialog).getByRole("img", { name: "Task 1 - bảo tàng.jpg" });
    expect(shown).toHaveAttribute("src", `https://r2.test/original/${CHART.id}`);
    expect(within(dialog).getByRole("status")).toHaveTextContent("Đang tải ảnh gốc…");
    fireEvent.load(shown);
    await waitFor(() => expect(within(dialog).queryByRole("status")).toBeNull());
  });

  it("moves through the pictures with ← and →, stopping at the ends", async () => {
    const { dialog } = await openChart();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(count(dialog)).toBe("3 / 3");
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(count(dialog)).toBe("3 / 3");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(count(dialog)).toBe("1 / 3");
    expect(dialog).toHaveAccessibleName("Bảng 16-12.jpg, ảnh 1 trên 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Ảnh sau" }));
    expect(count(dialog)).toBe("2 / 3");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Ảnh 3: Thẻ Part 2.jpg" }),
    );
    expect(count(dialog)).toBe("3 / 3");
    expect(
      within(dialog).getByRole("button", { name: "Ảnh 3: Thẻ Part 2.jpg" }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("zooms with + and −, back to fit with 0, and the percentage is the way back to fit", async () => {
    const { dialog } = await openChart();
    expect(zoom(dialog)).toBe("100%");
    fireEvent.keyDown(dialog, { key: "+" });
    expect(zoom(dialog)).toBe("150%");
    fireEvent.keyDown(dialog, { key: "+" });
    expect(zoom(dialog)).toBe("200%");
    fireEvent.keyDown(dialog, { key: "-" });
    expect(zoom(dialog)).toBe("150%");
    fireEvent.keyDown(dialog, { key: "0" });
    expect(zoom(dialog)).toBe("100%");
    await userEvent.click(within(dialog).getByRole("button", { name: "Phóng to" }));
    expect(zoom(dialog)).toBe("150%");
    // Zoomed in, the arrows move the picture rather than switch it.
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(count(dialog)).toBe("2 / 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Vừa màn hình" }));
    expect(zoom(dialog)).toBe("100%");
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(count(dialog)).toBe("3 / 3");
  });

  it("zooms to 200% on a double click and back to fit on another", async () => {
    const { dialog } = await openChart();
    const box = dialog.querySelector('[data-slot="viewer-picture"]')!;
    fireEvent.doubleClick(box);
    expect(zoom(dialog)).toBe("200%");
    fireEvent.doubleClick(box);
    expect(zoom(dialog)).toBe("100%");
  });

  it("closes on Esc and gives the focus back to the picture that opened it", async () => {
    const { opener } = await openChart();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("closes on a click on the ground outside the picture, not on the picture", async () => {
    const { opener, dialog } = await openChart();
    fireEvent.click(dialog.querySelector('[data-slot="viewer-picture"]')!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(dialog.querySelector('[data-slot="viewer-stage"]')!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("keeps the focus inside while it is open, and closes with Close", async () => {
    const { dialog } = await openChart();
    for (let i = 0; i < 12; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await userEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("downloads the picture from its top bar", async () => {
    const { dialog } = await openChart();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Tải xuống Task 1 - bảo tàng.jpg" }),
    );
    expect(download).toHaveBeenCalledWith(CHART);
  });

  it("renews the original's link once, then says it could not load, with Retry and Download", async () => {
    const { dialog } = await openChart();
    const original = () =>
      within(dialog).getByRole("img", { name: "Task 1 - bảo tàng.jpg" });
    fireEvent.error(original());
    await waitFor(() =>
      expect(original()).toHaveAttribute(
        "src",
        `https://r2.test/original/${CHART.id}/again`,
      ),
    );
    fireEvent.error(original());
    const alert = await within(dialog).findByRole("alert", {}, LAZY);
    expect(alert).toHaveTextContent("Không tải được ảnh.");
    expect(within(alert).getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
    await userEvent.click(
      within(alert).getByRole("button", { name: "Tải xuống Task 1 - bảo tàng.jpg" }),
    );
    expect(download).toHaveBeenCalledWith(CHART);
  });
});

describe("the zoom steps", () => {
  it("steps in to 400% and out no further than the fit", () => {
    expect(nextZoom(0.81, 0.81, true)).toBe(1);
    expect(nextZoom(3, 0.81, true)).toBe(4);
    expect(nextZoom(4, 0.81, true)).toBe(4);
    expect(nextZoom(1.5, 0.81, false)).toBe(1);
    expect(nextZoom(1, 0.81, false)).toBeNull();
  });
});

describe("the PDF viewer (DG-234, Q2)", () => {
  it("opens from the chip's page or name, with the page count, and closes on Esc", async () => {
    renderThread();
    const name = await screen.findByRole("button", {
      name: "Xem Hướng dẫn thi thử.pdf",
    });
    await userEvent.click(name);
    const dialog = await screen.findByRole("dialog", {}, LAZY);
    expect(dialog).toHaveAccessibleName("Hướng dẫn thi thử.pdf");
    expect(await within(dialog).findByText("Trang 1 / 3")).toBeInTheDocument();
    expect(dialog.querySelectorAll("[data-page]")).toHaveLength(3);
    fireEvent.keyDown(dialog, { key: "+" });
    expect(zoom(dialog)).toBe("125%");
    fireEvent.keyDown(dialog, { key: "0" });
    expect(zoom(dialog)).toBe("100%");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(name).toHaveFocus());
  });

  it("says a file it cannot read cannot be previewed, beside Download", async () => {
    renderThread();
    const name = await screen.findByRole("button", {
      name: "Xem Hướng dẫn thi thử.pdf",
    });
    // The bubble draws the first page on its own; only the viewer's read fails.
    await waitFor(() => expect(pdf.opened).toBeGreaterThan(0));
    pdf.fail = true;
    await userEvent.click(name);
    const dialog = await screen.findByRole("dialog", {}, LAZY);
    const alert = await within(dialog).findByRole("alert", {}, LAZY);
    expect(alert).toHaveTextContent(
      "Không xem trước được tệp này. Bạn vẫn tải xuống được.",
    );
    await userEvent.click(
      within(alert).getByRole("button", { name: "Tải xuống Hướng dẫn thi thử.pdf" }),
    );
    expect(download).toHaveBeenCalledWith(GUIDE);
  });
});
