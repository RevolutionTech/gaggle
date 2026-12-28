const KEY = "gaggle:labs";

/** Opening any page with ?labs shows unfinished games in that tab until it closes. */
export function labsEnabled(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Call at startup, before navigation drops the query. */
export function rememberLabs(): void {
  if (!new URLSearchParams(location.search).has("labs")) return;
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {}
}
