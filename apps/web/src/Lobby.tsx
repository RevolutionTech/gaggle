import { Button } from "@gaggle/game-kit/ui";
import { MAX_PLAYERS } from "@gaggle/protocol";
import { useState } from "react";
import { useLocation } from "wouter";
import { findGame, GameBanner, GameButton, listedGames } from "./GameCard.tsx";
import { HelpButton } from "./Help.tsx";
import { QrCode } from "./QrCode.tsx";
import type { SeatedProps } from "./RoomScreen.tsx";
import { StartGame } from "./StartGame.tsx";
import { TurnNotifications } from "./TurnNotifications.tsx";
import type { TurnNotificationControls } from "./useTurnNotifications.ts";

interface Props extends SeatedProps {
  notifications: TurnNotificationControls;
  onReturnToGame(): void;
}

export function Lobby({ notifications, onReturnToGame, ...props }: Props) {
  const { view, you, online, send } = props;
  const [, navigate] = useLocation();
  const [managing, setManaging] = useState<string | null>(null);
  const isHost = you === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.name;

  return (
    <>
      {view.match && (
        <div className="flex flex-col gap-2">
          <Button onClick={onReturnToGame}>Back to the game</Button>
          {isHost && (
            <Button variant="danger" disabled={!online} onClick={() => send({ type: "endGame" })}>
              End the game
            </Button>
          )}
        </div>
      )}

      <ChosenGame {...props} canChange={isHost && !view.match} />
      <Invite code={view.code} />

      <section className="flex flex-col gap-2">
        <h2 className="font-bold text-xl">
          Players{" "}
          <span className="font-normal">
            {view.players.length} of {MAX_PLAYERS}
          </span>
        </h2>
        <ul className="flex flex-col gap-2">
          {view.players.map((player) => {
            const canManage = isHost && player.id !== you;
            return (
              <li key={player.id} className="rounded-xl border-2 border-navy px-4 py-2">
                <div className="flex min-h-11 items-center gap-2">
                  <span className="min-w-0 grow truncate font-bold text-lg">
                    {player.name}
                    {player.id === you && <span className="font-normal"> (you)</span>}
                  </span>
                  {player.id === view.hostId && <Tag>Host</Tag>}
                  {!player.connected && <Tag>Away</Tag>}
                  {canManage && (
                    <button
                      type="button"
                      aria-expanded={managing === player.id}
                      aria-label={`Manage ${player.name}`}
                      onClick={() => setManaging(managing === player.id ? null : player.id)}
                      className="-mr-2 size-11 shrink-0 rounded-lg font-bold text-xl"
                    >
                      ⋯
                    </button>
                  )}
                </div>
                {canManage && managing === player.id && (
                  <div className="grid grid-cols-2 gap-2 py-2">
                    <Button
                      variant="secondary"
                      disabled={!online || !player.connected}
                      onClick={() => send({ type: "makeHost", playerId: player.id })}
                    >
                      Make host
                    </Button>
                    <Button
                      variant="danger"
                      disabled={!online}
                      onClick={() => send({ type: "remove", playerId: player.id })}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {!view.match &&
        (isHost ? (
          <StartGame key={view.gameId} {...props} />
        ) : (
          <p className="text-center">Waiting for {hostName ?? "the host"} to start the game.</p>
        ))}

      <TurnNotifications {...notifications} />

      <Button
        variant="secondary"
        className="mt-auto"
        disabled={!online}
        onClick={() => {
          send({ type: "leave" });
          navigate("/");
        }}
      >
        Leave room
      </Button>
    </>
  );
}

function ChosenGame({ view, online, send, canChange }: SeatedProps & { canChange: boolean }) {
  const [changing, setChanging] = useState(false);
  const game = findGame(view.gameId);
  const others = listedGames().filter((g) => g !== game);

  if (canChange && changing) {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-xl">Change game</h2>
        {others.map((other) => (
          <GameButton
            key={other.meta.id}
            game={other}
            disabled={!online}
            onClick={() => {
              send({ type: "chooseGame", gameId: other.meta.id });
              setChanging(false);
            }}
          />
        ))}
        <Button variant="secondary" onClick={() => setChanging(false)}>
          Keep {game.meta.name}
        </Button>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <GameBanner game={game} />
      <p className="text-center">{game.meta.description}</p>
      <div className="flex justify-center empty:hidden">
        <HelpButton game={game} label="How to play" />
      </div>
      {canChange && others.length > 0 && (
        <Button variant="secondary" onClick={() => setChanging(true)}>
          Change game
        </Button>
      )}
    </section>
  );
}

function Tag({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full bg-teal/25 px-3 py-1 font-medium text-sm">
      {children}
    </span>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/${code}`;
  // Both are missing on plain-HTTP pages, which phones use in development.
  const canShare = "share" in navigator;
  const canCopy = navigator.clipboard !== undefined;

  async function share() {
    try {
      if (canShare) {
        await navigator.share({ title: "Join my Gaggle room", url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2_000);
      }
    } catch {
      // The player closed the share sheet, or the browser refused.
    }
  }

  return (
    <section className="flex flex-col items-center gap-3 text-center">
      <h1 className="font-medium text-lg">
        Room code
        <span className="block font-extrabold text-6xl tracking-[0.15em] [margin-right:-0.15em]">
          {code}
        </span>
      </h1>
      <div className="w-52">
        <QrCode text={url} label={`QR code to join room ${code}`} />
      </div>
      <p>
        Scan to join, or go to <strong>{location.host}</strong> and type the code.
      </p>
      {(canShare || canCopy) && (
        <Button variant="secondary" onClick={share}>
          {canShare ? "Share link" : copied ? "Copied" : "Copy link"}
        </Button>
      )}
    </section>
  );
}
