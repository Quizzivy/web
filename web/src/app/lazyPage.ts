import { createElement, type ComponentType } from "react";
import { checkForUpdate } from "@/app/boot/version";
import { RecoveringPage, type PageSource } from "@/app/RecoveringPage";
import type { UnreachedFrame } from "@/app/Unreached";
import { loadSurface, type Surface } from "@/lib/i18n";

type Load = () => Promise<{ default: ComponentType }>;

/**
 * lazyPage is a route's `lazy` for a page inside a console, and lazyScreen for
 * one that owns the whole viewport, a layout included. Both load the module
 * whose default export is the route's component. A tree's first route names
 * the surfaces whose strings it renders (T-R11.12a), and nothing in the tree
 * renders before they are loaded.
 *
 * Neither ever rejects. The router keeps a `lazy` that failed and never calls
 * it again, so one lost connection would close the page until a reload. The
 * route gets a component that says so and tries again itself (T-R11.16).
 */
export const lazyPage = (load: Load, ...surfaces: Surface[]) =>
  lazyRoute("page", load, surfaces);

/** lazyScreen is `lazyPage` for a page or a layout that owns the whole viewport. */
export const lazyScreen = (load: Load, ...surfaces: Surface[]) =>
  lazyRoute("screen", load, surfaces);

function lazyRoute(frame: UnreachedFrame, load: Load, surfaces: readonly Surface[]) {
  let page: ComponentType | null = null;
  const source: PageSource = {
    opened: () => page,
    open: async () => {
      const [module] = await Promise.all([
        load(),
        Promise.all(surfaces.map(loadSurface)),
      ]);
      page = module.default;
      return page;
    },
  };
  return async (): Promise<{ Component: ComponentType }> => {
    try {
      return { Component: await source.open() };
    } catch {
      void checkForUpdate();
      return { Component: () => createElement(RecoveringPage, { frame, source }) };
    }
  };
}
