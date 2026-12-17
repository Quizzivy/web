import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import type { MessageAttachment } from "../api";
import type { LinkCache } from "../attachmentLinks";
import { MediaContext, type Media, type MediaFile, type Opened } from "../media";

const MediaViewer = lazy(() => import("./MediaViewer"));

/**
 * MediaProvider gives a thread's bubbles their links and opens the viewer,
 * a chunk of its own loaded on first open, outside the student bundle.
 */
export function MediaProvider({
  links,
  download,
  downloading,
  files,
  children,
}: Readonly<{
  links: LinkCache;
  download: (attachment: MessageAttachment) => void;
  downloading: string | null;
  files: readonly MediaFile[];
  children: ReactNode;
}>) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const value = useMemo<Media>(
    () => ({
      links,
      download,
      downloading,
      files,
      open: (kind, id, from) => setOpened({ kind, id, from }),
    }),
    [links, download, downloading, files],
  );
  return (
    <MediaContext value={value}>
      {children}
      {opened !== null && (
        <Suspense fallback={null}>
          <MediaViewer opened={opened} media={value} onClose={() => setOpened(null)} />
        </Suspense>
      )}
    </MediaContext>
  );
}
