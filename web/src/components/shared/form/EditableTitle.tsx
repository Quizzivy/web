import { useEffect, useRef, useState } from "react";
import { MarqueeText } from "@/components/shared/MarqueeText";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * EditableTitle is a page's title, renamed where it stands: pressed, it is a
 * field with its text selected. Enter, Escape and leaving the field all keep
 * what was typed, and a title left empty becomes `untitled`. The field is
 * named by `label`, and the title by `label` and what it says. A title wider
 * than its place scrolls.
 */
export function EditableTitle({
  title,
  label,
  untitled,
  maxLength,
  onChange,
}: Readonly<{
  title: string;
  label: string;
  untitled: string;
  maxLength?: number;
  onChange: (value: string) => void;
}>) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      trigger.current?.focus();
    }
  }, [editing]);
  return (
    <div
      className={cn(
        "min-w-16 flex-[0_1_auto]",
        !editing &&
          "group/editable-title hover:bg-hover hover:border-border -ml-2 rounded-[8px] border border-transparent transition-[background-color,border-color] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] motion-reduce:transition-none",
      )}
    >
      {editing ? (
        <Input
          ref={input}
          value={title}
          aria-label={label}
          maxLength={maxLength}
          className="text-stat lg:text-stat h-9 w-full px-2 py-0 leading-[34px] font-semibold tracking-[-0.02em]"
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => {
            const next = title.trim() || untitled;
            if (next !== title) onChange(next);
            setEditing(false);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key !== "Enter" && event.key !== "Escape") return;
            event.preventDefault();
            returnFocus.current = true;
            event.currentTarget.blur();
          }}
        />
      ) : (
        <button
          ref={trigger}
          type="button"
          aria-label={`${label}: ${title}`}
          className="text-stat relative block h-[34px] w-full min-w-0 rounded-[7px] py-0 pr-[calc(0.5rem+0.21em)] pl-2 text-left leading-[34px] font-semibold tracking-[-0.02em]"
          onClick={() => setEditing(true)}
        >
          <MarqueeText
            text={title || untitled}
            gapPx={48}
            maskPx={16}
            className="group-focus-within/editable-title:[&_.qz-marquee-track]:[animation-play-state:paused]! group-hover/editable-title:[&_.qz-marquee-track]:[animation-play-state:paused]!"
          />
        </button>
      )}
    </div>
  );
}
