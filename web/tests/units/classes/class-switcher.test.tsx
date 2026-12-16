import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import {
  ClassSwitcher,
  SEARCH_FROM,
  type ShownClass,
  type SwitchClass,
} from "@/features/classes/components/ClassSwitcher";
import "@/lib/i18n";

/** The centre's names: the teacher, then the days and the hours. */
const NAMES = [
  "Ngoc Anh - Tối thứ 2 + tối thứ 3 (19h30 - 20h15)",
  "Ngoc Anh - Tối thứ 2 + tối thứ 4 (18h00 - 19h30)",
  "Ngoc Anh - Tối thứ 3 + tối thứ 5 (19h30 - 21h00)",
  "Ngoc Anh - Tối thứ 4 + tối thứ 6 (19h30 - 20h15)",
  "Ngoc Anh - Tối thứ 5 + tối thứ 6 (18h00 - 19h30)",
  "Ngoc Anh - Sáng thứ 7 (8h00 - 9h30)",
  "Ngoc Anh - Sáng thứ 7 (9h45 - 11h15)",
  "Ngoc Anh - Chiều thứ 7 (14h00 - 15h30)",
  "Ngoc Anh - Chiều thứ 7 (15h45 - 17h15)",
  "Ngoc Anh - Tối thứ 7 (18h00 - 19h30)",
  "Ngoc Anh - Sáng CN (8h00 - 9h30)",
  "Ngoc Anh - Sáng CN (9h45 - 11h15)",
  "Ngoc Anh - Chiều CN (14h00 - 15h30)",
  "Ngoc Anh - Chiều CN (15h45 - 17h15)",
  "Ngoc Anh - IELTS 6.5 tối thứ 2, 4, 6 (20h30 - 21h45)",
  "Ngoc Anh - IELTS Foundation tối thứ 3 + tối thứ 5 (17h45 - 19h15)",
  "Ngoc Anh - TOEIC 600 trưa thứ 2 + trưa thứ 4 (11h30 - 12h45)",
  "Ngoc Anh - Giao tiếp người đi làm tối thứ 6 (20h00 - 21h30)",
  "Ngoc Anh - Kids Starters chiều thứ 4 + chiều thứ 6 (16h30 - 17h45)",
  "Ngoc Anh - Kids Movers chiều thứ 3 + chiều thứ 5 (16h30 - 17h45)",
];
const CLASSES: SwitchClass[] = NAMES.map((name, index) => ({
  id: `018f0000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`,
  name,
}));
const ARCHIVED: ShownClass = {
  id: "018f0000-0000-7000-8000-0000000000aa",
  name: "Ngoc Anh - Hè 2026 tối thứ 2 + tối thứ 4 (19h30 - 21h00)",
  archived: true,
};
const shownOf = (klass: SwitchClass): ShownClass => ({ ...klass, archived: false });

function Harness({
  classes,
  first,
  all,
  onChange,
}: Readonly<{
  classes: readonly SwitchClass[];
  first: ShownClass | null;
  all?: string;
  onChange?: (id: string | null) => void;
}>) {
  const [shown, setShown] = useState<ShownClass | null>(first);
  return (
    <ClassSwitcher
      label="Lớp"
      classes={classes}
      shown={shown}
      {...(all === undefined ? {} : { all })}
      onChange={(id) => {
        onChange?.(id);
        const next = classes.find((klass) => klass.id === id);
        setShown(next === undefined ? null : shownOf(next));
      }}
    />
  );
}

function open(props: Parameters<typeof Harness>[0]) {
  render(<Harness {...props} />);
  return userEvent.setup();
}

const trigger = () => screen.getByRole("button", { name: /^Lớp: / });
const options = () =>
  within(screen.getByRole("listbox", { name: "Lớp" }))
    .getAllByRole("option")
    .map((option) => option.textContent);

describe("ClassSwitcher (Quizzivy/web#208)", () => {
  it("names one class with nothing to press", () => {
    open({ classes: CLASSES.slice(0, 1), first: shownOf(CLASSES[0]!) });
    expect(screen.getByText(NAMES[0]!)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("names the one class on Reports' “All classes” too, since the two are the same report", () => {
    open({ classes: CLASSES.slice(0, 1), first: null, all: "Tất cả lớp" });
    expect(screen.getByText(NAMES[0]!)).toBeVisible();
    expect(screen.queryByText("Tất cả lớp")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws nothing without a class", () => {
    const { container } = render(<Harness classes={[]} first={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is one button with the whole name from two classes, whose list ticks the class shown and picks another", async () => {
    const changes = vi.fn();
    const user = open({
      classes: CLASSES.slice(0, 3),
      first: shownOf(CLASSES[0]!),
      onChange: changes,
    });
    expect(trigger()).toHaveTextContent(NAMES[0]!);
    expect(trigger()).toHaveAccessibleName(`Lớp: ${NAMES[0]}`);
    await user.click(trigger());
    expect(options()).toEqual(NAMES.slice(0, 3));
    expect(screen.getByRole("option", { name: NAMES[0]! })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByPlaceholderText("Tìm lớp")).toBeNull();
    await user.click(screen.getByRole("option", { name: NAMES[2]! }));
    expect(changes).toHaveBeenCalledWith(CLASSES[2]!.id);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger()).toHaveTextContent(NAMES[2]!);
    expect(trigger()).toHaveFocus();
  });

  it("moves with the arrow keys and picks with Enter when there is no search", async () => {
    const changes = vi.fn();
    const user = open({
      classes: CLASSES.slice(0, 3),
      first: shownOf(CLASSES[0]!),
      onChange: changes,
    });
    trigger().focus();
    await user.keyboard("{Enter}");
    const list = screen.getByRole("listbox", { name: "Lớp" });
    expect(list).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(changes).toHaveBeenCalledWith(CLASSES[2]!.id);
  });

  it(`opens without a search below ${SEARCH_FROM} classes`, async () => {
    const user = open({
      classes: CLASSES.slice(0, SEARCH_FROM - 1),
      first: shownOf(CLASSES[0]!),
    });
    await user.click(trigger());
    expect(options()).toHaveLength(SEARCH_FROM - 1);
    expect(screen.queryByPlaceholderText("Tìm lớp")).toBeNull();
  });

  it(`opens with the search focused from ${SEARCH_FROM} classes`, async () => {
    const user = open({
      classes: CLASSES.slice(0, SEARCH_FROM),
      first: shownOf(CLASSES[1]!),
    });
    await user.click(trigger());
    expect(screen.getByPlaceholderText("Tìm lớp")).toHaveFocus();
    expect(screen.getByRole("combobox", { name: "Tìm lớp" })).toHaveAttribute(
      "aria-controls",
      screen.getByRole("listbox", { name: "Lớp" }).id,
    );
  });

  it("searches twenty classes ignoring accents and case, and Enter picks the first match", async () => {
    const changes = vi.fn();
    const user = open({
      classes: CLASSES,
      first: shownOf(CLASSES[0]!),
      onChange: changes,
    });
    await user.click(trigger());
    expect(options()).toHaveLength(20);
    await user.keyboard("THU 7");
    expect(options()).toEqual([NAMES[5], NAMES[6], NAMES[7], NAMES[8], NAMES[9]]);
    await user.keyboard("{Enter}");
    expect(changes).toHaveBeenCalledWith(CLASSES[5]!.id);
    expect(trigger()).toHaveTextContent(NAMES[5]!);
  });

  it("says when nothing matches, and Esc empties the search before it closes the list", async () => {
    const user = open({ classes: CLASSES, first: shownOf(CLASSES[0]!) });
    await user.click(trigger());
    await user.keyboard("pre ielts");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Không có lớp nào khớp “pre ielts”.",
    );
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await user.keyboard("{Escape}");
    expect(screen.getByPlaceholderText("Tìm lớp")).toHaveValue("");
    expect(options()).toHaveLength(20);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it("names an archived class opened by its address, marks it, lists it last, and drops it once another is chosen", async () => {
    const user = open({ classes: CLASSES.slice(0, 1), first: ARCHIVED });
    expect(trigger()).toHaveAccessibleName(`Lớp: ${ARCHIVED.name}, Đã lưu trữ`);
    expect(within(trigger()).getByText("Đã lưu trữ")).toBeVisible();
    await user.click(trigger());
    expect(options()).toEqual([NAMES[0], ARCHIVED.name]);
    expect(
      screen.getByRole("option", { name: `${ARCHIVED.name}, Đã lưu trữ` }),
    ).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("option", { name: NAMES[0]! }));
    // The archived class leaves the list once another is chosen, which leaves one.
    expect(screen.getByText(NAMES[0]!)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Đã lưu trữ")).toBeNull();
  });

  it("puts Reports' “All classes” first, and leaves it out while searching", async () => {
    const changes = vi.fn();
    const user = open({
      classes: CLASSES,
      first: shownOf(CLASSES[3]!),
      all: "Tất cả lớp",
      onChange: changes,
    });
    await user.click(trigger());
    expect(options()[0]).toBe("Tất cả lớp");
    expect(options()).toHaveLength(21);
    await user.keyboard("kids");
    expect(options()).toEqual([NAMES[18], NAMES[19]]);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("option", { name: "Tất cả lớp" }));
    expect(changes).toHaveBeenCalledWith(null);
  });
});
