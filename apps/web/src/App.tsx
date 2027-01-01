import { ROOM_CODE_LENGTH, roomCodeSchema } from "@gaggle/protocol";
import { useEffect } from "react";
import { Redirect, Route, Switch } from "wouter";
import { CreditsPage } from "./Credits.tsx";
import { GamePage } from "./GamePage.tsx";
import { Home } from "./Home.tsx";
import { RoomMissing, RoomPage } from "./RoomPage.tsx";

/**
 * Starts each newly opened page at the top. Wouter raises `pushState` for these, but not for
 * Back and Forward, where the browser restores the place the player was at.
 */
function useScrollToTopOnNavigation() {
  useEffect(() => {
    const scrollToTop = () => window.scrollTo(0, 0);
    addEventListener("pushState", scrollToTop);
    return () => removeEventListener("pushState", scrollToTop);
  }, []);
}

export function App() {
  useScrollToTopOnNavigation();
  return (
    <Switch>
      <Route path="/">
        <Home />
      </Route>
      <Route path="/everything">
        <Home showHiddenGames />
      </Route>
      <Route path="/credits">
        <CreditsPage />
      </Route>
      <Route path="/games/:gameId">{({ gameId }) => <GamePage gameId={gameId} />}</Route>
      {/* Help once had pages of its own, which people may still have links to. */}
      <Route path="/help/:gameId">
        {({ gameId }) => <Redirect to={`/games/${gameId}`} replace />}
      </Route>
      <Route path="/:code">
        {({ code }) => {
          const parsed = roomCodeSchema.safeParse(code.toUpperCase());
          if (parsed.success) return <RoomPage key={parsed.data} code={parsed.data} />;
          return <RoomMissing code={code.slice(0, ROOM_CODE_LENGTH).toUpperCase()} />;
        }}
      </Route>
      <Route>
        <RoomMissing />
      </Route>
    </Switch>
  );
}
