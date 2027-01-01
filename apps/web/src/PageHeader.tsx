import { Link } from "wouter";
import { type RoomSettings, SettingsButton } from "./Settings.tsx";

/** Goes to the home page. A player in a room keeps their seat. */
export function HomeLink({ showName = false }: { showName?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Gaggle home"
      className="flex min-h-11 min-w-11 shrink-0 items-center gap-2 rounded-lg font-extrabold text-xl tracking-tight"
    >
      <img src="/icon.png" alt="" width={96} height={96} className="size-8 rounded-lg" />
      {showName && "Gaggle"}
    </Link>
  );
}

/** The top of a page: the way home and the settings. */
export function PageHeader({ room }: { room?: RoomSettings | undefined }) {
  return (
    <header className="-mt-3 -mr-2 -mb-2 flex items-center justify-between gap-2">
      <HomeLink showName />
      <SettingsButton room={room} />
    </header>
  );
}
