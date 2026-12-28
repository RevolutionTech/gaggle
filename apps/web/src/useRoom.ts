import { type NoticeReason, type RoomMessage, type RoomView, SOCKET_PATH } from "@gaggle/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { Connection, type ConnectionStatus } from "./connection.ts";
import { deviceToken } from "./identity.ts";
import { reloadForUpdate } from "./reloadForUpdate.ts";
import { StreamStore } from "./streams.ts";

export interface RoomState {
  status: ConnectionStatus;
  /** The latest view, kept on screen while reconnecting. */
  view: RoomView | null;
  /** When the current phase times out, by this phone's `Date.now()`. */
  endsAt: number | null;
  notice: NoticeReason | null;
  /** The room never existed or has expired. */
  missing: boolean;
}

const INITIAL: RoomState = {
  status: "connecting",
  view: null,
  endsAt: null,
  notice: null,
  missing: false,
};

export interface RoomControls {
  send(message: RoomMessage): void;
  streams: StreamStore;
}

/** Stays in one room for as long as the component is mounted. Use a key to change rooms. */
export function useRoom(code: string): RoomState & RoomControls {
  const [state, setState] = useState(INITIAL);
  const connectionRef = useRef<Connection | null>(null);
  const [streams] = useState(
    () => new StreamStore((message) => connectionRef.current?.send(message)),
  );

  useEffect(() => {
    const update = (change: Partial<RoomState>) => setState((s) => ({ ...s, ...change }));
    const url = new URL(SOCKET_PATH, location.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

    const isVisible = () => document.visibilityState === "visible";
    // Lets the server notify players about their turn only while they are not looking.
    const reportVisible = () => connection.send({ type: "visible", visible: isVisible() });

    const connection = new Connection({
      createSocket: () => new WebSocket(url),
      onStatus: (status) => {
        update({ status });
        // Entering again after every reconnect is what restores the player's seat.
        if (status === "connected") {
          connection.send({ type: "enter", code, token: deviceToken() });
          reportVisible();
        }
      },
      onMessage: (message) => {
        if (message.type === "room") {
          const { view } = message;
          const left = view.match?.timeLeftMs ?? null;
          const endsAt = left === null ? null : Date.now() + left;
          streams.setPhase(view.match?.id ?? "", view.match?.phaseKey ?? "", view.you);
          update({ view, endsAt, missing: false });
        } else if (message.type === "stream") streams.receive(message);
        else if (message.type === "notice") update({ notice: message.reason });
        else if (message.type === "noRoom") update({ missing: true });
      },
      onOutdated: reloadForUpdate,
    });
    connectionRef.current = connection;

    // A phone waking up may hold a socket that died while it slept.
    const onWake = () => {
      if (isVisible()) connection.checkNow();
    };
    document.addEventListener("visibilitychange", reportVisible);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("online", onWake);

    connection.start();
    return () => {
      document.removeEventListener("visibilitychange", reportVisible);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("online", onWake);
      connection.stop();
    };
  }, [code, streams]);

  const send = useCallback((message: RoomMessage) => {
    setState((s) => ({ ...s, notice: null }));
    connectionRef.current?.send(message);
  }, []);

  return { ...state, streams, send };
}
