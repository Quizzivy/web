import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLink, useMedia } from "@/features/messages/media";

/**
 * LessonPicture is a picture in a lesson, with its words under it. All of it
 * is the button that opens the viewer; the tile in its corner says so. An
 * address that has run out is renewed once without a word, and a picture that
 * still does not load says so and can be asked for again.
 */
export function LessonPicture({
  assetId,
  alt,
}: Readonly<{ assetId: string; alt: string }>) {
  const { t } = useTranslation();
  const media = useMedia();
  const link = useLink(media, assetId, "original", true);
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);
  const renewed = useRef(false);

  if (link.url === null || (link.url !== undefined && broken === link.url))
    return (
      <figure
        role="alert"
        className="bg-muted text-ui flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3.5"
      >
        <span className="min-w-0 flex-[1_1_180px]">
          <span className="block">{t("messages.media.imgError")}</span>{" "}
          <span className="text-muted-fg block text-sm break-words">{alt}</span>
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setBroken(null);
            if (link.url === null) link.retry();
            else void link.renew();
          }}
        >
          {t("common.retry")}
        </Button>
      </figure>
    );

  return (
    <figure>
      <div className="bg-card relative overflow-hidden rounded-2xl border">
        {!loaded && <Skeleton className="h-50 w-full rounded-none" />}
        {link.url !== undefined && (
          <img
            src={link.url}
            alt={alt}
            hidden={!loaded}
            className="mx-auto block h-auto max-w-full"
            onLoad={() => setLoaded(true)}
            onError={() => {
              if (renewed.current) {
                setBroken(link.url ?? null);
                return;
              }
              renewed.current = true;
              void link.renew();
            }}
          />
        )}
        {loaded && (
          <button
            type="button"
            aria-label={t("student.lesson.zoom", { alt })}
            onClick={(event) => media?.open("image", assetId, event.currentTarget)}
            className="group absolute inset-0 cursor-zoom-in rounded-2xl focus-visible:-outline-offset-2"
          >
            <span className="bg-card shadow-card group-hover:bg-muted absolute right-2 bottom-2 grid size-9 place-items-center rounded-[9px] border">
              <Maximize2 aria-hidden="true" className="size-4" />
            </span>
          </button>
        )}
      </div>
      <figcaption aria-hidden="true" className="text-muted-fg mt-2 text-sm break-words">
        {alt}
      </figcaption>
    </figure>
  );
}
