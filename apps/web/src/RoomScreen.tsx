import type { NoticeReason, RoomMessage, RoomView } from "@gaggle/protocol";
import { useState } from "react";
import { ClaimRequests } from "./ClaimRequests.tsx";
import { GameScreen } from "./GameScreen.tsx";
import { Lobby } from "./Lobby.tsx";
import type { StreamStore } from "./streams.ts";
import { useTurnNotifications } from "./useTurnNotifications.ts";
import { useWakeLock } from "./useWakeLock.ts";

export interface SeatedProps {
  view: RoomView;
  /** The viewer's own player ID. */
  you: string;
  online: boolean;
  /** Why the last thing this player asked for was refused. */
  notice: NoticeReason | null;
  send(message: RoomMessage): void;
}

interface Props extends SeatedProps {
  endsAt: number | null;
  streams: StreamStore;
}

/** What a player with a seat sees: the current game, or the lobby around it. */
export function RoomScreen({ endsAt, streams, ...props }: Props) {
  const { match } = props.view;
  // Remembering the match, rather than a flag, brings everyone into each new game.
  useWakeLock(match !== null);
  const notifications = useTurnNotifications(props.online, props.send);
  const [lobbyDuring, setLobbyDuring] = useState<string | null>(null);

  return (
    <>
      <ClaimRequests {...props} />
      {match && match.id !== lobbyDuring ? (
        <GameScreen
          {...props}
          notifications={notifications}
          match={match}
          endsAt={endsAt}
          streams={streams}
          onOpenLobby={() => setLobbyDuring(match.id)}
        />
      ) : (
        <Lobby
          {...props}
          notifications={notifications}
          onReturnToGame={() => setLobbyDuring(null)}
        />
      )}
    </>
  );
}
