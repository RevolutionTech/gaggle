import { createRoomResponseSchema, ROOMS_PATH } from "@gaggle/protocol";
import { useState } from "react";
import { useLocation } from "wouter";
import { CREATED_STATE } from "./createdState.ts";

/** Creates a room for a game and goes to it. */
export function useCreateRoom() {
  const [, navigate] = useLocation();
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

  return { createRoom, creating, failed };
}

export function CreateRoomFailure() {
  return (
    <p role="alert" className="font-medium text-coral-deep">
      Couldn't start a room. Check your connection and try again.
    </p>
  );
}
