import type { ClientGame } from "@gaggle/game-kit/client";
import { clientGames } from "@gaggle/games/client";
import { type ReactNode, useState } from "react";
import { Link } from "wouter";
import { FullScreenDialog } from "./FullScreenDialog.tsx";
import { GameBanner } from "./GameCard.tsx";
import { RoomMissing } from "./RoomPage.tsx";
import { Screen } from "./Screen.tsx";
import { SettingsBar } from "./Settings.tsx";

/** How to play a game, at an address of its own. */
export function HelpPage({ gameId }: { gameId: string }) {
  const game = clientGames.find((g) => g.meta.id === gameId);
  if (!game?.Help) return <RoomMissing />;
  return (
    <Screen>
      <SettingsBar />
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
export function HelpButton({ game, children }: { game: ClientGame; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!game.Help) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-11 items-center gap-2 rounded-lg px-3 font-bold underline"
      >
        {children}
      </button>
      {open && (
        <FullScreenDialog label={`How to play ${game.meta.name}`} onClose={() => setOpen(false)}>
          <HelpContent game={game} />
        </FullScreenDialog>
      )}
    </>
  );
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
