import { Button } from "@gaggle/game-kit/ui";
import type { MatchView } from "@gaggle/protocol";
import { useMemo } from "react";
import { findGame } from "./GameCard.tsx";
import { HelpButton } from "./Help.tsx";
import { HelpIcon } from "./icons.tsx";
import { type RoomSettings, SettingsButton } from "./Settings.tsx";
import type { StreamStore } from "./streams.ts";

interface Props extends RoomSettings {
  match: MatchView;
  endsAt: number | null;
  streams: StreamStore;
  onOpenLobby(): void;
}

export function GameScreen({ match, endsAt, streams, onOpenLobby, ...room }: Props) {
  const { view, you, online, send } = room;
  const { id: matchId, phaseKey } = match;
  const stream = useMemo(() => streams.forPhase(matchId, phaseKey), [streams, matchId, phaseKey]);
  const game = findGame(match.gameId);

  const isHost = you === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.name ?? "the host";
  const isPlaying = match.players.some((p) => p.id === you);
  const stillHere = view.players.filter((p) => match.players.some((m) => m.id === p.id));
  const away = stillHere.filter((p) => !p.connected);
  const canRematch = stillHere.length === match.players.length && away.length === 0;

  return (
    <>
      <header className="flex items-center justify-between gap-1">
        <h1 className="font-bold text-lg leading-tight">{game.meta.name}</h1>
        <div className="-mr-2 flex shrink-0">
          <HelpButton game={game}>
            <HelpIcon />
            <span className="sr-only">Help</span>
          </HelpButton>
          <button
            type="button"
            onClick={onOpenLobby}
            className="min-h-11 rounded-lg px-1 font-bold underline"
          >
            Room {view.code}
          </button>
          <SettingsButton room={room} />
        </div>
      </header>

      {!isPlaying && (
        <p className="rounded-xl bg-teal/25 px-4 py-2 text-center">
          You're watching. You can play in the next game.
        </p>
      )}
      {!match.isOver && away.length > 0 && (
        <p className="rounded-xl bg-yellow/40 px-4 py-2 text-center">
          Waiting for {away.map((p) => p.name).join(" and ")} to come back…
        </p>
      )}

      <game.Ui
        key={match.id}
        view={match.view}
        you={isPlaying ? you : null}
        players={match.players}
        online={online}
        endsAt={endsAt}
        stream={stream}
        act={(action) => send({ type: "act", matchId, phaseKey, action })}
      />

      {match.isOver &&
        (isHost ? (
          <div className="flex flex-col gap-2">
            {canRematch && (
              <Button
                disabled={!online}
                onClick={() =>
                  send({
                    type: "startGame",
                    playerIds: match.players.map((p) => p.id),
                  })
                }
              >
                Play again
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={!online}
              onClick={() => send({ type: "endGame" })}
            >
              Change players
            </Button>
          </div>
        ) : (
          <p className="text-center">Waiting for {hostName} to start the next game.</p>
        ))}
    </>
  );
}
