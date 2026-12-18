import { useOutletContext } from "react-router";

/**
 * What a detail page may set in the phone's header, once it knows it, and puts
 * back to null as it goes: its own title, and where the back arrow leads when
 * that is not the route's own way back.
 */
export interface DetailShell {
  setTitle: (title: string | null) => void;
  setBack: (path: string | null) => void;
}

export function useDetailShell(): DetailShell {
  return useOutletContext<DetailShell>();
}
