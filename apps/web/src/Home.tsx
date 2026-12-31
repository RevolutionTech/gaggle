import { Button, TextField } from "@gaggle/game-kit/ui";
import { createRoomResponseSchema, ROOM_CODE_LENGTH, ROOMS_PATH } from "@gaggle/protocol";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { CREATED_STATE } from "./createdState.ts";
import { GameButton, listedGames } from "./GameCard.tsx";
import { Screen } from "./Screen.tsx";
import { SettingsButton } from "./Settings.tsx";

export function Home() {
  const [, navigate] = useLocation();
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  async function createRoom(gameId: string) {
    setCreating(true);
    setFailed(false);
    try {
      const response = await fetch(ROOMS_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId }),
      });
      if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`);
      const room = createRoomResponseSchema.parse(await response.json());
      navigate(`/${room.code}`, { state: CREATED_STATE });
    } catch {
      setFailed(true);
      setCreating(false);
    }
  }

  return (
    <Screen>
      <header className="relative flex flex-col items-center gap-2 text-center">
        <div className="absolute -top-3 -right-2">
          <SettingsButton />
        </div>
        <img
          src="/logo.svg"
          alt="Three laughing geese at a party"
          width={656}
          height={592}
          className="h-auto w-36"
        />
        <h1 className="font-extrabold text-5xl tracking-tight">Gaggle</h1>
        <p className="text-balance text-lg">Games for your entire flock</p>
      </header>

      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (code.length === ROOM_CODE_LENGTH) navigate(`/${code}`);
        }}
      >
        <TextField
          label="Room code"
          value={code}
          onChange={(event) =>
            setCode(
              event.target.value
                .toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, ROOM_CODE_LENGTH),
            )
          }
          autoCapitalize="characters"
          autoCorrect="off"
          enterKeyHint="go"
          className="text-center font-bold text-2xl uppercase tracking-[0.2em]"
        />
        <Button
          type="submit"
          variant="secondary"
          className="shrink-0"
          disabled={code.length !== ROOM_CODE_LENGTH}
        >
          Join room
        </Button>
      </form>

      <section className="flex flex-col gap-3 border-navy/20 border-t-2 pt-6">
        <h2 className="font-bold text-xl">Or pick a game to start a room</h2>
        {failed && (
          <p role="alert" className="font-medium text-coral-deep">
            Couldn't start a room. Check your connection and try again.
          </p>
        )}
        {listedGames().map((game) => (
          <GameButton
            key={game.meta.id}
            game={game}
            disabled={creating}
            onClick={() => createRoom(game.meta.id)}
          />
        ))}
      </section>

      <Link href="/credits" className="self-center rounded-lg px-3 py-2.5 font-bold underline">
        Credits
      </Link>
    </Screen>
  );
}
