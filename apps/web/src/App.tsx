import { ROOM_CODE_LENGTH, roomCodeSchema } from "@gaggle/protocol";
import { Route, Switch } from "wouter";
import { CreditsPage } from "./Credits.tsx";
import { HelpPage } from "./Help.tsx";
import { Home } from "./Home.tsx";
import { RoomMissing, RoomPage } from "./RoomPage.tsx";

export function App() {
  return (
    <Switch>
      <Route path="/">
        <Home />
      </Route>
      <Route path="/credits">
        <CreditsPage />
      </Route>
      <Route path="/help/:gameId">{({ gameId }) => <HelpPage gameId={gameId} />}</Route>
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
