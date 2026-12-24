import { useLocation, useNavigation } from "react-router";

/** useNextPath is the path being opened, or the page's own while none is. */
export function useNextPath(): string {
  const { pathname } = useLocation();
  return useNavigation().location?.pathname ?? pathname;
}
