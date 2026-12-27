import type { RoomMessage, RoomView } from "@gaggle/protocol";
import { useState } from "react";
import { ClaimRequests } from "./ClaimRequests.tsx";
import { GameScreen } from "./GameScreen.tsx";
import { Lobby } from "./Lobby.tsx";

export interface SeatedProps {
  view: RoomView;
  /** The viewer's own player ID. */
  you: string;
  online: boolean;
  send(message: RoomMessage): void;
}

/** What a player with a seat sees: the current game, or the lobby around it. */
export function RoomScreen(props: SeatedProps) {
  const { match } = props.view;
  // Remembering the match, rather than a flag, brings everyone into each new game.
  const [lobbyDuring, setLobbyDuring] = useState<string | null>(null);

  return (
    <>
      <ClaimRequests {...props} />
      {match && match.id !== lobbyDuring ? (
        <GameScreen {...props} match={match} onOpenLobby={() => setLobbyDuring(match.id)} />
      ) : (
        <Lobby {...props} onReturnToGame={() => setLobbyDuring(null)} />
      )}
    </>
  );
}
