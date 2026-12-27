import type { ConnectionStatus } from "./connection.ts";
import { useConnectionStatus } from "./useConnectionStatus.ts";

const STATUS: Record<ConnectionStatus, { label: string; dot: string }> = {
  connecting: { label: "Connecting…", dot: "animate-pulse bg-beak" },
  connected: { label: "Connected", dot: "bg-emerald-600" },
  reconnecting: { label: "Reconnecting…", dot: "animate-pulse bg-beak" },
  outdated: { label: "Close this tab and open Gaggle again to update", dot: "bg-red-600" },
};

export function App() {
  const { label, dot } = STATUS[useConnectionStatus()];

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
      <img src="/icon.svg" alt="" className="size-20" />
      <h1 className="font-extrabold text-5xl tracking-tight">Gaggle</h1>
      <p className="text-lg">Party games for people in the same room.</p>
      <p role="status" className="mt-4 flex items-center gap-2 font-medium">
        <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${dot}`} />
        {label}
      </p>
    </main>
  );
}
