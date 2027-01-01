import { tabTitle } from "@gaggle/game-kit/client";
import { useEffect } from "react";

/** Names the browser tab after a game while the page is shown. */
export function useTabTitle(gameName: string | undefined): void {
  useEffect(() => {
    if (gameName) document.title = tabTitle(gameName);
    // Runs even without a name: the server may have sent the page with a game's title.
    return () => {
      document.title = tabTitle();
    };
  }, [gameName]);
}
