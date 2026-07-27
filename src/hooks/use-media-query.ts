import { useEffect, useState } from "react";

import { SPLIT_LAYOUT_QUERY } from "@/lib/constants";

/** Tracks a CSS media query's match state, updating live on viewport resize. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** Whether the editor should show the desktop two-column split layout. */
export function useIsSplitLayout(): boolean {
  return useMediaQuery(SPLIT_LAYOUT_QUERY);
}
