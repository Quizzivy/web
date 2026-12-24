import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigation } from "react-router";

/** A page that answers sooner than this shows with no line: a flash is worse than nothing. */
const SHOWN_AFTER_MS = 150;

/**
 * NavigationLine is the thin line that runs under a console's bar while the
 * next page's code is on its way (T-R11.17). `page` is what it names: the
 * destination being opened, where the next page is one. With reduced motion it stands still at full
 * width.
 */
export function NavigationLine({ page }: Readonly<{ page: string | undefined }>) {
  const { t } = useTranslation();
  const opening = useNavigation().location?.key;
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    if (opening === undefined) return;
    const timer = window.setTimeout(() => setShown(opening), SHOWN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [opening]);

  if (opening === undefined || shown !== opening) return null;
  return (
    <div className="relative z-10 h-0 flex-none">
      <div
        role="progressbar"
        aria-label={
          page === undefined ? t("common.opening") : t("common.openingPage", { page })
        }
        className="absolute inset-x-0 -top-px h-0.5 overflow-hidden"
      >
        <span className="qz-indet bg-brand block h-full w-2/5 motion-reduce:w-full" />
      </div>
    </div>
  );
}
