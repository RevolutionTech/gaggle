import { seatTokenSchema } from "@gaggle/protocol";
import { useSyncExternalStore } from "react";

const TOKEN_KEY = "gaggle:token";
const NAME_KEY = "gaggle:name";

/** The secret that holds this device's seats. Never put it in a URL or on screen. */
export function deviceToken(): string {
  const key = TOKEN_KEY + devIdentity();
  const saved = seatTokenSchema.safeParse(read(key));
  if (saved.success) return saved.data;

  // crypto.randomUUID is missing on plain-HTTP pages, which phones use in development.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  write(key, token);
  return token;
}

export function savedName(): string {
  return read(NAME_KEY + devIdentity()) ?? "";
}

export function saveName(name: string): void {
  write(NAME_KEY + devIdentity(), name);
  for (const listener of nameListeners) listener();
}

const nameListeners = new Set<() => void>();

function onNameSaved(listener: () => void): () => void {
  nameListeners.add(listener);
  return () => nameListeners.delete(listener);
}

/** The saved name, kept up to date when it changes in the settings. */
export function useSavedName(): string {
  return useSyncExternalStore(onNameSaved, savedName);
}

/** In development, ?as=alice makes a tab act as a separate device. */
function devIdentity(): string {
  if (!import.meta.env.DEV) return "";
  const as = new URLSearchParams(location.search).get("as");
  if (as) sessionStorage.setItem("gaggle:as", as);
  const current = as ?? sessionStorage.getItem("gaggle:as");
  return current ? `:${current}` : "";
}

// Browsers can block storage. The player then keeps their seat until the page closes.
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {}
}
