import { type NoticeReason, type RoomMessage, type RoomView, SOCKET_PATH } from "@gaggle/protocol";
import { useEffect, useRef, useState } from "react";
import { Connection, type ConnectionStatus } from "./connection.ts";
import { deviceToken } from "./identity.ts";
import { reloadForUpdate } from "./reloadForUpdate.ts";

export interface RoomState {
  status: ConnectionStatus;
  /** The latest view, kept on screen while reconnecting. */
  view: RoomView | null;
  notice: NoticeReason | null;
  /** The room never existed or has expired. */
  missing: boolean;
}

const INITIAL: RoomState = { status: "connecting", view: null, notice: null, missing: false };

/** Stays in one room for as long as the component is mounted. Use a key to change rooms. */
export function useRoom(code: string): RoomState & { send(message: RoomMessage): void } {
  const [state, setState] = useState(INITIAL);
  const connectionRef = useRef<Connection | null>(null);

  useEffect(() => {
    const update = (change: Partial<RoomState>) => setState((s) => ({ ...s, ...change }));
    const url = new URL(SOCKET_PATH, location.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

    const connection = new Connection({
      createSocket: () => new WebSocket(url),
      onStatus: (status) => {
        update({ status });
        // Entering again after every reconnect is what restores the player's seat.
        if (status === "connected") connection.send({ type: "enter", code, token: deviceToken() });
      },
      onMessage: (message) => {
        if (message.type === "room") update({ view: message.view, missing: false });
        else if (message.type === "notice") update({ notice: message.reason });
        else if (message.type === "noRoom") update({ missing: true });
      },
      onOutdated: reloadForUpdate,
    });
    connectionRef.current = connection;

    // A phone waking up may hold a socket that died while it slept.
    const onWake = () => {
      if (document.visibilityState === "visible") connection.checkNow();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("online", onWake);

    connection.start();
    return () => {
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("online", onWake);
      connection.stop();
    };
  }, [code]);

  return {
    ...state,
    send(message) {
      setState((s) => ({ ...s, notice: null }));
      connectionRef.current?.send(message);
    },
  };
}
