import { SOCKET_PATH } from "@gaggle/protocol";
import { useEffect, useState } from "react";
import { Connection, type ConnectionStatus } from "./connection.ts";
import { reloadForUpdate } from "./reloadForUpdate.ts";

export function useConnectionStatus(): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    const url = new URL(SOCKET_PATH, location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

    const connection = new Connection({
      createSocket: () => new WebSocket(url),
      onStatus: setStatus,
      onOutdated: reloadForUpdate,
    });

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
  }, []);

  return status;
}
