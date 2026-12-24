import { useCallback, useState, type ComponentType } from "react";
import { reopen } from "@/app/boot/reopen";
import { Unreached, type UnreachedFrame } from "@/app/Unreached";

/** PageSource is a page's code: how to fetch it, and the page once it is here. */
export interface PageSource {
  readonly opened: () => ComponentType | null;
  readonly open: () => Promise<ComponentType>;
}

/**
 * RecoveringPage is the page whose code did not arrive on the first try: the
 * lost connection card until another try brings it, then the page itself, on
 * later visits too.
 */
export function RecoveringPage({
  frame,
  source,
}: Readonly<{ frame: UnreachedFrame; source: PageSource }>) {
  const [Page, setPage] = useState<ComponentType | null>(source.opened);
  const retry = useCallback(async () => {
    const page = await reopen(source.open);
    if (page !== null) setPage(() => page);
  }, [source]);
  return Page === null ? <Unreached frame={frame} onRetry={retry} /> : <Page />;
}
