import { Button, TextField } from "@gaggle/game-kit/ui";
import { createRoomResponseSchema, ROOM_CODE_LENGTH, ROOMS_PATH } from "@gaggle/protocol";
import { useState } from "react";
import { useLocation } from "wouter";
import { Screen } from "./Screen.tsx";

export function Home() {
  const [, navigate] = useLocation();
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  async function createRoom() {
    setCreating(true);
    setFailed(false);
    try {
      const response = await fetch(ROOMS_PATH, { method: "POST" });
      if (!response.ok) throw new Error(`Creating a room failed: ${response.status}`);
      const room = createRoomResponseSchema.parse(await response.json());
      navigate(`/${room.code}`);
    } catch {
      setFailed(true);
      setCreating(false);
    }
  }

  return (
    <Screen>
      <header className="flex flex-col items-center gap-3 text-center">
        <img
          src="/logo.webp"
          alt="Three laughing geese at a party"
          width={576}
          height={590}
          className="h-auto w-56"
        />
        <h1 className="font-extrabold text-5xl tracking-tight">Gaggle</h1>
        <p className="text-balance text-lg">Party games for people in the same room.</p>
      </header>

      <div className="flex flex-col gap-2">
        <Button onClick={createRoom} disabled={creating}>
          {creating ? "Starting…" : "Start a room"}
        </Button>
        {failed && (
          <p role="alert" className="text-center font-medium text-coral-deep">
            Couldn't start a room. Check your connection and try again.
          </p>
        )}
      </div>

      <form
        className="flex flex-col gap-3 border-navy/20 border-t-2 pt-6"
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
          className="text-center font-bold text-3xl tracking-[0.3em]"
        />
        <Button type="submit" variant="secondary" disabled={code.length !== ROOM_CODE_LENGTH}>
          Join room
        </Button>
      </form>
    </Screen>
  );
}
