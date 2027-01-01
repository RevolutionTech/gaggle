import type { ClientGame } from "@gaggle/game-kit/client";
import { Button } from "@gaggle/game-kit/ui";
import { clientGames } from "@gaggle/games/client";
import { Link } from "wouter";
import { CreditSection, GameCredits, hasCredits } from "./Credits.tsx";
import { CreateRoomFailure, useCreateRoom } from "./createRoom.tsx";
import { GameBanner, GenreTags } from "./GameCard.tsx";
import { HowToPlayButton } from "./Help.tsx";
import { PageHeader } from "./PageHeader.tsx";
import { RoomMissing } from "./RoomPage.tsx";
import { Screen } from "./Screen.tsx";
import { useTabTitle } from "./useTabTitle.ts";

/** A game's landing page, for links from elsewhere. Nothing in the app leads here. */
export function GamePage({ gameId }: { gameId: string }) {
  const game = clientGames.find((g) => g.meta.id === gameId);
  if (!game) return <RoomMissing />;
  return <GameLanding game={game} />;
}

function GameLanding({ game }: { game: ClientGame }) {
  const { createRoom, creating, failed } = useCreateRoom();
  useTabTitle(game.meta.name);
  return (
    <Screen>
      <PageHeader />
      <GameBanner game={game} nameIsPageHeading />
      <div className="flex flex-col gap-3">
        <p className="text-lg">{game.meta.description}</p>
        <GenreTags game={game} />
      </div>
      <HowToPlayButton game={game} />
      <div className="flex flex-col gap-2">
        {failed && <CreateRoomFailure />}
        <Button disabled={creating} onClick={() => createRoom(game.meta.id)}>
          Create a room
        </Button>
      </div>
      {hasCredits(game) && (
        <CreditSection title="Credits">
          <GameCredits game={game} />
          <Link href="/credits" className="self-start rounded-lg py-2.5 font-bold underline">
            All credits
          </Link>
        </CreditSection>
      )}
    </Screen>
  );
}
