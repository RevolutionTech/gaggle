import { Button, TextField } from "@gaggle/game-kit/ui";
import {
  MAX_NAME_LENGTH,
  playerNameSchema,
  type RoomMessage,
  type RoomView,
} from "@gaggle/protocol";
import { useState } from "react";
import { findGame, GameBanner } from "./GameCard.tsx";
import { savedName, saveName } from "./identity.ts";

interface Props {
  view: RoomView;
  online: boolean;
  send(message: RoomMessage): void;
}

export function JoinRoom({ view, online, send }: Props) {
  const [name, setName] = useState(savedName);
  const parsed = playerNameSchema.safeParse(name);
  const claimed = view.players.find((p) => p.id === view.pendingClaim);

  if (claimed) {
    return (
      <div className="flex grow flex-col justify-center gap-4 text-center">
        <h1 className="font-extrabold text-3xl">Ask the host to let you back in</h1>
        <p className="text-lg">
          They'll see a request for <strong>{claimed.name}</strong> on their phone.
        </p>
        <Button
          variant="secondary"
          disabled={!online}
          onClick={() => send({ type: "claim", playerId: null })}
        >
          Cancel
        </Button>
      </div>
    );
  }

  // A host who is here would only be giving their own seat away.
  const claimable = view.players.filter((p) => p.id !== view.hostId || !p.connected);

  return (
    <>
      <GameBanner game={findGame(view.gameId)} />
      <h1 className="text-center font-extrabold text-3xl">Join room {view.code}</h1>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!online || !parsed.success) return;
          saveName(parsed.data);
          send({ type: "join", name: parsed.data });
        }}
      >
        <TextField
          label="Your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_NAME_LENGTH}
          enterKeyHint="go"
        />
        <Button type="submit" disabled={!online || !parsed.success}>
          Join
        </Button>
      </form>

      {claimable.length > 0 && (
        <details className="border-navy/20 border-t-2 pt-4">
          <summary className="min-h-12 py-2 font-bold text-lg">Already in this room?</summary>
          <p className="mb-3">Pick your name, and the host can give you your place back.</p>
          <ul className="flex flex-col gap-2">
            {claimable.map((player) => (
              <li key={player.id}>
                <Button
                  variant="secondary"
                  className="w-full"
                  disabled={!online}
                  onClick={() => send({ type: "claim", playerId: player.id })}
                >
                  I'm {player.name}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
