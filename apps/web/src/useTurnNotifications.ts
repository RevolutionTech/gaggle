import type { RoomMessage } from "@gaggle/protocol";
import { useEffect, useState } from "react";
import {
  clearNotifications,
  currentEndpoint,
  pushSupport,
  rememberRoom,
  showSample,
  turnOffPush,
  turnOnPush,
} from "./push.ts";

export interface TurnNotificationControls {
  status: "on" | "off" | "blocked" | "needs-install" | "none";
  /** The last attempt to change the setting did not work. */
  failed: boolean;
  /** The player has just turned them on, and been shown a sample. */
  sampleShown: boolean;
  /** False while a change is under way, or with no connection to tell the server. */
  canChange: boolean;
  change(on: boolean): void;
}

/**
 * Notifies a player when it is their turn. The choice applies to every room on this device.
 * Leave out `send` outside a room: each room is told when the player is next in it.
 */
export function useTurnNotifications(
  online: boolean,
  send?: (message: RoomMessage) => void,
): TurnNotificationControls {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sampleShown, setSampleShown] = useState(false);
  const support = pushSupport();

  // Each room has to be told, and telling it again after reconnecting does no harm.
  useEffect(() => {
    if (!online) return;
    let stopped = false;
    currentEndpoint()
      .then(async (endpoint) => {
        if (stopped) return;
        setOn(endpoint !== null);
        if (endpoint === null || !send) return;
        send({ type: "notify", endpoint });
        await rememberRoom();
      })
      // Offline, or the browser refused. The next connection tries again.
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [online, send]);

  const inRoom = send !== undefined;
  useEffect(() => {
    if (!inRoom) return;
    const clear = () => {
      if (document.visibilityState === "visible") clearNotifications().catch(() => {});
    };
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [inRoom]);

  async function change(turnOn: boolean) {
    setBusy(true);
    setFailed(false);
    setSampleShown(false);
    try {
      const endpoint = turnOn ? await turnOnPush() : null;
      if (!turnOn) await turnOffPush();
      setOn(endpoint !== null);
      send?.({ type: "notify", endpoint });
      if (endpoint === null) return;
      if (inRoom) await rememberRoom();
      await showSample();
      setSampleShown(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return {
    status: support === "available" ? (on ? "on" : "off") : support,
    failed,
    sampleShown,
    canChange: online && !busy,
    change,
  };
}
