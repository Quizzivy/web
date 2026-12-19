import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Eye, Monitor, Smartphone, X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import { Segmented } from "@/components/ui/segmented";
import { preventLocalEscapeDismissal } from "@/lib/localEscape";
import { StudentPreviewPane } from "./StudentPreviewPane";
import { WINDOW_FRAME, type PreviewDevice } from "./previewFrame";

/**
 * PreviewWindow is a paper as its student gets it, over the whole window: a
 * bar that names the test, switches the frame between Computer and Phone and
 * closes it, over the frame that holds `children` while it is open. Esc and
 * "Close preview" close it through `onOpenChange`, focus stays inside, and on
 * close it returns to the control that opened it, or to the `<main>` that
 * control was in when it has gone.
 */
export function PreviewWindow({
  open,
  title,
  onOpenChange,
  children,
}: Readonly<{
  open: boolean;
  title: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}>) {
  const { t } = useTranslation();
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const opener = useRef<HTMLElement | null>(null);
  const page = useRef<HTMLElement | null>(null);
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="bg-overlay fixed inset-0 z-(--z-dialog)" />
        <Primitive.Content
          aria-label={t("builder.previewAsStudent")}
          aria-labelledby={undefined}
          aria-describedby={undefined}
          className="text-fg fixed inset-0 z-(--z-dialog) flex flex-col gap-3 p-3.5 outline-none!"
          onEscapeKeyDown={preventLocalEscapeDismissal}
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            opener.current =
              active instanceof HTMLElement && active !== document.body ? active : null;
            page.current = opener.current?.closest("main") ?? null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = opener.current?.isConnected ? opener.current : page.current;
            opener.current = null;
            page.current = null;
            const active = document.activeElement;
            if (active === null || active === document.body) target?.focus();
          }}
        >
          <div className="bg-card shadow-float flex flex-none flex-wrap items-center gap-2.5 rounded-xl border py-2 pr-2.5 pl-3.5">
            <Eye aria-hidden="true" className="size-4 flex-none" />
            <Primitive.Title className="min-w-0 flex-1 truncate text-base font-semibold">
              {t("builder.previewTitle", { title })}
            </Primitive.Title>
            <Segmented
              size="sm"
              label={t("tests.detail.preview.device")}
              value={device}
              onChange={(value) => setDevice(value === "phone" ? "phone" : "desktop")}
              options={[
                {
                  value: "desktop",
                  label: t("tests.detail.preview.computer"),
                  icon: Monitor,
                },
                {
                  value: "phone",
                  label: t("tests.detail.preview.phone"),
                  icon: Smartphone,
                },
              ]}
            />
            <Primitive.Close
              aria-label={t("builder.previewClose")}
              className="hover:bg-hover grid size-8.5 flex-none cursor-pointer place-items-center rounded-[8px]"
            >
              <X aria-hidden="true" className="size-4.5" />
            </Primitive.Close>
          </div>
          <div className="flex min-h-0 flex-1 justify-center">
            <StudentPreviewPane device={device} sizes={WINDOW_FRAME}>
              {open ? children : null}
            </StudentPreviewPane>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
