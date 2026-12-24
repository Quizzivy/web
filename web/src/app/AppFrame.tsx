import { useEffect } from "react";
import type { DataRouter } from "react-router";
import { AppStateLayer } from "./boot/AppStateLayer";
import { BootSplash } from "./boot/BootSplash";
import { trackActivity } from "./boot/activity";
import { usePagePreload } from "./boot/preload";
import { useVersionWatch } from "./boot/version";

/**
 * AppFrame is everything that stands over the routes: the boot splash, the
 * overlay layer, the watch for a newer build, and the fetching of a page's code
 * when a link to it is pointed at. It renders beside the
 * router rather than inside it, so it is on screen while a deep link's lazy
 * route code is still loading and survives a route that fails to load.
 */
export function AppFrame({ router }: Readonly<{ router: DataRouter }>) {
  useEffect(() => trackActivity(), []);
  useVersionWatch(router);
  usePagePreload(router);
  return (
    <>
      <BootSplash router={router} />
      <AppStateLayer router={router} />
    </>
  );
}
