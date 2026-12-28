import type { ClientGame } from "@gaggle/game-kit/client";
import { Button } from "@gaggle/game-kit/ui";
import { clientGames } from "@gaggle/games/client";
import { useState } from "react";
import { Link } from "wouter";
import { GameBanner } from "./GameCard.tsx";
import { RoomMissing } from "./RoomPage.tsx";
import { Screen } from "./Screen.tsx";

export const helpPath = (game: ClientGame) => `/help/${game.meta.id}`;

/** How to play a game, at an address of its own. */
export function HelpPage({ gameId }: { gameId: string }) {
  const game = clientGames.find((g) => g.meta.id === gameId);
  if (!game?.Help) return <RoomMissing />;
  return (
    <Screen>
      <HelpContent game={game} />
      <Link
        href="/"
        className="rounded-xl border-2 border-navy bg-yellow px-6 py-3 text-center font-bold text-lg"
      >
        Back to start
      </Link>
    </Screen>
  );
}

/** Shows the same help on top of a room, which stays connected underneath. */
export function HelpButton({ game, label }: { game: ClientGame; label: string }) {
  const [open, setOpen] = useState(false);
  if (!game.Help) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-lg px-3 font-bold underline"
      >
        {label}
      </button>
      {open && (
        <dialog
          ref={openDialog}
          aria-label={`How to play ${game.meta.name}`}
          onClose={() => setOpen(false)}
          className="m-0 h-dvh max-h-none w-full max-w-none bg-white text-navy"
        >
          <Screen>
            <HelpContent game={game} />
            <Button onClick={() => setOpen(false)}>Close</Button>
          </Screen>
        </dialog>
      )}
    </>
  );
}

function openDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

function HelpContent({ game }: { game: ClientGame }) {
  return (
    <>
      <GameBanner game={game} />
      <h1 className="font-extrabold text-3xl">How to play</h1>
      {game.Help && <game.Help />}
    </>
  );
}
