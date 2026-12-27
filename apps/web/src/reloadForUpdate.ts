const KEY = "gaggle:reloadedAt";
const MIN_INTERVAL_MS = 60_000;

/** Reloads for the current version, but not in a loop if reloading did not help. */
export function reloadForUpdate(): void {
  const last = Number(sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < MIN_INTERVAL_MS) return;
  sessionStorage.setItem(KEY, String(Date.now()));
  location.reload();
}
