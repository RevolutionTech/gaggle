import type { NoticeReason } from "@gaggle/protocol";
import { useState } from "react";
import type { ConnectionStatus } from "./connection.ts";
import { findGame } from "./GameCard.tsx";
import { JoinRoom } from "./JoinRoom.tsx";
import { PageHeader } from "./PageHeader.tsx";
import { RoomScreen } from "./RoomScreen.tsx";
import { Screen } from "./Screen.tsx";
import { useRoom } from "./useRoom.ts";
import { useTabTitle } from "./useTabTitle.ts";

const STATUS: Record<Exclude<ConnectionStatus, "connected">, string> = {
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  outdated: "Close this tab and open Gaggle again to update.",
};

const NOTICES: Record<NoticeReason, string> = {
  "name-taken": "Someone here already has that name. Try another.",
  "room-full": "This room is full.",
  "claim-denied": "The host said no. You can join with a new name.",
  removed: "The host removed you from the room.",
};

export function RoomPage({ code }: { code: string }) {
  const { status, view, notice, missing, endsAt, streams, send } = useRoom(code);
  useTabTitle(view && !missing ? findGame(view.gameId).meta.name : undefined);
  // Someone the host removed, perhaps while offline and so with no notice, or who left in
  // another tab, must not be put straight back in.
  const [hadSeat, setHadSeat] = useState(false);
  if (view?.you && !hadSeat) setHadSeat(true);
  if (missing) return <RoomMissing code={code} />;

  const online = status === "connected";
  // The settings tell a seated player that a name is taken, next to where they typed it.
  const shownNotice = view?.you && notice === "name-taken" ? null : notice;
  return (
    <Screen>
      {status !== "connected" && (
        <p role="status" className="rounded-xl bg-yellow/40 px-4 py-2 text-center font-medium">
          {STATUS[status]}
        </p>
      )}
      {shownNotice && (
        <p
          role="alert"
          className="rounded-xl border-2 border-coral px-4 py-3 text-center font-medium"
        >
          {NOTICES[shownNotice]}
        </p>
      )}
      {!view?.you && <PageHeader />}
      {view &&
        (view.you ? (
          <RoomScreen
            view={view}
            you={view.you}
            online={online}
            notice={notice}
            endsAt={endsAt}
            streams={streams}
            send={send}
          />
        ) : (
          <JoinRoom view={view} online={online} autoJoin={!hadSeat} notice={notice} send={send} />
        ))}
    </Screen>
  );
}

export function RoomMissing({ code }: { code?: string }) {
  return (
    <Screen>
      <PageHeader />
      <div className="flex grow flex-col items-center justify-center gap-4 text-center">
        <h1 className="font-extrabold text-3xl">
          {code ? `No room called ${code}` : "Page not found"}
        </h1>
        <p className="text-lg">
          {code
            ? "Check the code, or the room may have ended."
            : "That link doesn't lead anywhere."}
        </p>
      </div>
    </Screen>
  );
}
