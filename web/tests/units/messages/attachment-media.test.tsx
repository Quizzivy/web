import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { LinkCache } from "@/features/messages/attachmentLinks";
import { AnnouncementCard } from "@/features/messages/components/AnnouncementCard";
import { AttachmentChip } from "@/features/messages/components/AttachmentChip";
import { MediaProvider } from "@/features/messages/components/MediaProvider";
import { MessageBubble } from "@/features/messages/components/MessageBubble";
import { staffAttach } from "@/features/messages/components/StaffAttach";
import { keepLocalPicture } from "@/features/messages/attachments";
import {
  BUBBLE_BOX,
  fitPicture,
  mediaFilesOf,
  PHONE_BOX,
  type MediaFile,
  type ViewedFile,
} from "@/features/messages/media";
import type { components } from "@/lib/api/schema";
import { GUIDE, uid } from "./support";

type Attachment = components["schemas"]["MessageAttachment"];

const drawn = vi.hoisted(() => ({ pages: 12, fail: false, opened: [] as string[] }));
vi.mock("@/features/messages/pdf", () => ({
  openPdf: (url: string) => {
    drawn.opened.push(url);
    return {
      promise: drawn.fail
        ? Promise.reject(new Error("InvalidPDFException"))
        : Promise.resolve({
            numPages: drawn.pages,
            getPage: () =>
              Promise.resolve({ getViewport: () => ({ width: 600, height: 840 }) }),
          }),
      destroy: () => Promise.resolve(),
    };
  },
  drawPage: () => ({ height: 340, done: Promise.resolve(), cancel: () => {} }),
}));

const PHOTO: Attachment = {
  id: uid(701),
  filename: "Unit 4 - Bao.jpg",
  bytes: 1_887_436,
  preview: { width: 480, height: 640 },
  mimeType: "image/jpeg",
};
const BOARD: Attachment = {
  id: uid(702),
  filename: "Bảng 16-12.jpg",
  bytes: 2_516_582,
  preview: { width: 640, height: 480 },
  mimeType: "image/jpeg",
};
const OLD_PHOTO: Attachment = { ...PHOTO, id: uid(703), preview: null };
const LISTENING: Attachment = {
  id: uid(704),
  filename: "Unit 4 Listening.mp3",
  bytes: 5_033_164,
  preview: null,
  mimeType: "audio/mpeg",
};

/** fakeLinks mints `https://r2.test/{variant}/{id}/{n}`, n counting the mints of that file. */
function fakeLinks() {
  const minted = new Map<string, number>();
  const mint = (id: string, variant: string) => {
    const key = `${variant}/${id}`;
    const n = (minted.get(key) ?? 0) + 1;
    minted.set(key, n);
    return Promise.resolve(`https://r2.test/${key}/${n}`);
  };
  const links = {
    get: vi.fn((id: string, variant: "original" | "preview") => {
      const key = `${variant}/${id}`;
      const n = minted.get(key);
      return n === undefined
        ? mint(id, variant)
        : Promise.resolve(`https://r2.test/${key}/${n}`);
    }),
    renew: vi.fn((id: string, variant: "original" | "preview") => mint(id, variant)),
  } satisfies LinkCache;
  return links;
}

function file(attachment: Attachment, minute = 0): MediaFile {
  return {
    attachment,
    sender: { name: "Giàu Bùi", avatarUrl: null },
    at: new Date(Date.UTC(2026, 11, 17, 13, minute)).toISOString(),
  };
}

let links: ReturnType<typeof fakeLinks>;
let download: ReturnType<typeof vi.fn<(attachment: ViewedFile) => void>>;

function Thread({
  files = [],
  children,
}: Readonly<{ files?: MediaFile[]; children: ReactNode }>) {
  return (
    <MediaProvider links={links} download={download} downloading={null} files={files}>
      {children}
    </MediaProvider>
  );
}

beforeEach(() => {
  links = fakeLinks();
  download = vi.fn<(attachment: ViewedFile) => void>();
  drawn.pages = 12;
  drawn.fail = false;
  drawn.opened = [];
});

describe("a picture's size in the bubble (DG-234, Q4)", () => {
  it("keeps the ratio within 280 × 320, and 232 × 280 on a phone", () => {
    expect(fitPicture({ width: 900, height: 1200 }, BUBBLE_BOX)).toEqual({
      width: 240,
      height: 320,
      cropped: false,
    });
    expect(fitPicture({ width: 900, height: 1200 }, PHONE_BOX)).toEqual({
      width: 210,
      height: 280,
      cropped: false,
    });
    expect(fitPicture({ width: 1200, height: 900 }, BUBBLE_BOX)).toEqual({
      width: 280,
      height: 210,
      cropped: false,
    });
  });

  it("is never larger than the preview", () => {
    expect(fitPicture({ width: 200, height: 100 }, BUBBLE_BOX)).toEqual({
      width: 200,
      height: 100,
      cropped: false,
    });
  });

  it("cuts a picture longer than 1:3 to 1:3, either way, and says so", () => {
    expect(fitPicture({ width: 100, height: 600 }, BUBBLE_BOX)).toEqual({
      width: 100,
      height: 300,
      cropped: true,
    });
    expect(fitPicture({ width: 3000, height: 300 }, BUBBLE_BOX)).toEqual({
      width: 280,
      height: 93,
      cropped: true,
    });
    expect(fitPicture({ width: 300, height: 100 }, BUBBLE_BOX).cropped).toBe(false);
  });
});

describe("a picture in a bubble", () => {
  it("reserves its box from the preview's size before it loads, and loads the preview", async () => {
    render(
      <Thread>
        <MessageBubble mine={false} body={null} attachment={PHOTO} time="20:02" />
      </Thread>,
    );
    const box = document.querySelector<HTMLElement>(
      '[data-slot="attachment-picture"]',
    )!;
    expect(box.style.getPropertyValue("--qz-pic-w")).toBe("240px");
    expect(box.style.getPropertyValue("--qz-pic-h")).toBe("320px");
    expect(box.style.getPropertyValue("--qz-pic-pw")).toBe("210px");
    expect(box.style.getPropertyValue("--qz-pic-ph")).toBe("280px");
    const button = screen.getByRole("button", { name: "Xem ảnh Unit 4 - Bao.jpg" });
    await waitFor(() =>
      expect(button.querySelector("img")).toHaveAttribute(
        "src",
        `https://r2.test/preview/${PHOTO.id}/1`,
      ),
    );
    expect(links.get).toHaveBeenCalledWith(PHOTO.id, "preview");
    expect(links.get).not.toHaveBeenCalledWith(PHOTO.id, "original");
    expect(screen.queryByRole("button", { name: /Tải xuống/ })).not.toBeInTheDocument();
  });

  it("drops the bubble's ground for a picture alone, and keeps it with 4px round a picture under text", () => {
    const { rerender } = render(
      <Thread>
        <MessageBubble mine body={null} attachment={PHOTO} time="20:02" />
      </Thread>,
    );
    const body = () => document.querySelector('[data-slot="bubble-body"]')!;
    expect(body()).not.toHaveClass("bg-primary");
    expect(body()).toHaveClass("p-0", "border-0");
    rerender(
      <Thread>
        <MessageBubble mine body="Cô chấm rồi nhé." attachment={PHOTO} time="20:02" />
      </Thread>,
    );
    expect(body()).toHaveClass("bg-primary", "p-1");
  });

  it("is the chip as today when the server has no preview", () => {
    render(
      <Thread>
        <MessageBubble mine={false} body={null} attachment={OLD_PHOTO} time="20:02" />
      </Thread>,
    );
    expect(document.querySelector('[data-slot="attachment-chip"]')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xem ảnh/ })).not.toBeInTheDocument();
    expect(links.get).not.toHaveBeenCalled();
  });

  it("renews a link that failed without a word, then says it could not load, with Retry and Download", async () => {
    render(
      <Thread>
        <MessageBubble mine={false} body={null} attachment={PHOTO} time="20:02" />
      </Thread>,
    );
    const img = () =>
      screen.getByRole("button", { name: /Xem ảnh/ }).querySelector("img")!;
    await waitFor(() =>
      expect(img()).toHaveAttribute("src", expect.stringMatching(/\/1$/)),
    );
    fireEvent.error(img());
    await waitFor(() =>
      expect(img()).toHaveAttribute("src", expect.stringMatching(/\/2$/)),
    );
    expect(links.renew).toHaveBeenCalledWith(
      PHOTO.id,
      "preview",
      `https://r2.test/preview/${PHOTO.id}/1`,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.error(img());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Không tải được ảnh.");
    await userEvent.click(
      within(alert).getByRole("button", { name: "Tải xuống Unit 4 - Bao.jpg" }),
    );
    expect(download).toHaveBeenCalledWith(PHOTO);
    await userEvent.click(within(alert).getByRole("button", { name: "Thử lại" }));
    await waitFor(() =>
      expect(img()).toHaveAttribute("src", expect.stringMatching(/\/3$/)),
    );
  });

  it("shows a picture on its way as a waiting box, fetching nothing", () => {
    render(
      <Thread>
        <MessageBubble mine body={null} attachment={PHOTO} time="" status="sending" />
      </Thread>,
    );
    expect(screen.getByRole("img", { name: "Unit 4 - Bao.jpg" })).toBeInTheDocument();
    expect(links.get).not.toHaveBeenCalled();
  });

  it("shows a class announcement's picture the same way, under its text", () => {
    render(
      <Thread>
        <AnnouncementCard body="Thẻ Part 2." attachment={BOARD} time="17:42" />
      </Thread>,
    );
    expect(
      screen.getByRole("button", { name: "Xem ảnh Bảng 16-12.jpg" }),
    ).toBeInTheDocument();
  });
});

describe("the bubble's width (DG-234)", () => {
  it("wraps the text to the file's width, so no space is left beside it", () => {
    render(
      <Thread>
        <MessageBubble
          mine={false}
          body="Hướng dẫn làm bài thi thử, em đọc trước nhé."
          attachment={GUIDE}
          time="19:41"
        />
      </Thread>,
    );
    const text = document.querySelector('[data-slot="bubble-text"]')!;
    expect(text).toHaveClass("[contain:inline-size]");
    expect(document.querySelector('[data-slot="attachment-chip"]')).toHaveClass("w-70");
  });

  it("leaves a message with no file as wide as its text", () => {
    render(
      <Thread>
        <MessageBubble
          mine={false}
          body="Dạ em cảm ơn cô ạ!"
          attachment={null}
          time="20:11"
        />
      </Thread>,
    );
    expect(document.querySelector('[data-slot="bubble-text"]')).not.toHaveClass(
      "[contain:inline-size]",
    );
  });
});

describe("the chip's slots (DG-234)", () => {
  it("puts the preview above the row and the children under it, and the tile in the icon's place", () => {
    render(
      <AttachmentChip
        file={GUIDE}
        action={null}
        preview={<div data-testid="page" />}
        tile={<span data-testid="tile" />}
      >
        <div data-testid="player" />
      </AttachmentChip>,
    );
    const chip = document.querySelector('[data-slot="attachment-chip"]')!;
    const order = [...chip.querySelectorAll("[data-testid]")].map((n) =>
      n.getAttribute("data-testid"),
    );
    expect(order).toEqual(["page", "tile", "player"]);
    expect(chip.querySelector("svg")).toBeNull();
  });

  it("makes the name a button that opens the file, when asked", async () => {
    const onClick = vi.fn();
    render(
      <AttachmentChip
        file={GUIDE}
        action={null}
        open={{ label: "Xem Hướng dẫn thi thử.pdf", onClick }}
      />,
    );
    const name = screen.getByRole("button", { name: "Xem Hướng dẫn thi thử.pdf" });
    expect(name).toHaveTextContent("Hướng dẫn thi thử.pdf");
    await userEvent.click(name);
    expect(onClick).toHaveBeenCalledWith(name);
  });

  it("keeps the kind's tile without a tile given", () => {
    render(<AttachmentChip file={GUIDE} action={null} />);
    expect(document.querySelector('[data-slot="attachment-chip"] svg')).not.toBeNull();
  });
});

describe("a PDF in a bubble (DG-234, Q2)", () => {
  it("draws the first page above the chip and gives the page count once read", async () => {
    render(
      <Thread files={[file(GUIDE)]}>
        <MessageBubble
          mine={false}
          body={null}
          attachment={GUIDE}
          time="19:41"
          onDownload={vi.fn()}
        />
      </Thread>,
    );
    expect(await screen.findByText("PDF · 12 trang · 1.2 MB")).toBeInTheDocument();
    expect(drawn.opened).toEqual([`https://r2.test/original/${GUIDE.id}/1`]);
    expect(document.querySelector('[data-slot="pdf-page"] canvas')).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Xem Hướng dẫn thi thử.pdf" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tải xuống Hướng dẫn thi thử.pdf" }),
    ).toBeInTheDocument();
  });

  it("is the chip as today when pdf.js cannot read the file", async () => {
    drawn.fail = true;
    render(
      <Thread files={[file(GUIDE)]}>
        <MessageBubble mine={false} body={null} attachment={GUIDE} time="19:41" />
      </Thread>,
    );
    await waitFor(() =>
      expect(document.querySelector('[data-slot="pdf-page"]')).toBeNull(),
    );
    expect(links.renew).toHaveBeenCalledTimes(1);
    expect(screen.getByText("PDF · 1.2 MB")).toBeInTheDocument();
  });
});

describe("a sound in a bubble (DG-234, Q5)", () => {
  it("puts the product's player under the chip, in the bubble's colours on the reader's own", async () => {
    render(
      <Thread>
        <MessageBubble mine body={null} attachment={LISTENING} time="19:40" />
      </Thread>,
    );
    const audio = await waitFor(() => {
      const element = document.querySelector("audio");
      expect(element).not.toBeNull();
      return element!;
    });
    expect(audio).toHaveAttribute("src", `https://r2.test/original/${LISTENING.id}/1`);
    expect(audio).toHaveAttribute("preload", "metadata");
    expect(audio.closest(".on-primary")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Phát" })).toBeInTheDocument();
  });
});

describe("a picture waiting in the composer (DG-234)", () => {
  it("shows a 40px thumbnail of the file on the device, fetching nothing", () => {
    const created = vi.fn(() => "blob:local-photo");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: created,
    });
    const attach = staffAttach(() => Promise.resolve(BOARD));
    keepLocalPicture(BOARD.id, new File(["x"], "board.jpg", { type: "image/jpeg" }));
    const { waiting } = attach({
      draft: { text: "", attachment: BOARD },
      setAttachment: () => {},
    });
    render(<>{waiting}</>);
    const thumb = document.querySelector('[data-slot="waiting-thumbnail"]');
    expect(thumb).toHaveAttribute("src", "blob:local-photo");
    expect(thumb).toHaveClass("size-10");
    expect(created).toHaveBeenCalledTimes(1);
  });
});

describe("the thread's files", () => {
  it("lists every file of the loaded messages, oldest first, with who sent it", () => {
    const files = mediaFilesOf([
      {
        attachment: BOARD,
        sender: { name: "Phan Minh Đức", avatarUrl: null },
        createdAt: "2026-12-17T14:41:00Z",
      },
      {
        attachment: null,
        sender: { name: "x", avatarUrl: null },
        createdAt: "2026-12-17T14:00:00Z",
      },
      {
        attachment: PHOTO,
        sender: { name: "Giàu Bùi", avatarUrl: null },
        createdAt: "2026-12-17T14:40:00Z",
      },
    ]);
    expect(files.map((f) => f.attachment.id)).toEqual([PHOTO.id, BOARD.id]);
    expect(files[1]!.sender?.name).toBe("Phan Minh Đức");
  });
});
