import type { ClientGame } from "@gaggle/game-kit/client";
import { type ReactNode, useState } from "react";
import { FullScreenDialog } from "./FullScreenDialog.tsx";
import { GameBanner } from "./GameCard.tsx";
import { HelpIcon } from "./icons.tsx";

/** The way into how to play where there is room to name it. Takes no space without help. */
export function HowToPlayButton({ game }: { game: ClientGame }) {
  return (
    <div className="flex justify-center empty:hidden">
      <HelpButton game={game}>
        <HelpIcon />
        How to play
      </HelpButton>
    </div>
  );
}

/** Shows how to play on top of the page, so a room underneath stays connected. */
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
