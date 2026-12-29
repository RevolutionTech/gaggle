import { PUSH_KEY_PATH, pushEndpointSchema, pushKeyResponseSchema } from "@gaggle/protocol";

/** What this browser allows. iPhones allow notifications only from the Home Screen. */
export function pushSupport(): "available" | "blocked" | "needs-install" | "none" {
  // All of these are missing on plain-HTTP pages, which phones use in development.
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return Notification.permission === "denied" ? "blocked" : "available";
  }
  // iPads claim to be Macs, but no Mac has a touch screen.
  const isApplePhone =
    /iPhone|iPad/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return isApplePhone && window.isSecureContext ? "needs-install" : "none";
}

/** Where to send notifications if they are already on, or null if they are off. */
export async function currentEndpoint(): Promise<string | null> {
  if (pushSupport() !== "available" || Notification.permission !== "granted") return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? subscribe() : null;
}

/** Call from a tap, or the browser may refuse to ask. Returns null if the player says no. */
export async function turnOnPush(): Promise<string | null> {
  return (await Notification.requestPermission()) === "granted" ? subscribe() : null;
}

/**
 * Shows what a turn notification looks like, so that any warning from the browser comes up
 * now and not during a game.
 */
export async function showSample(): Promise<void> {
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage("show-sample");
}

/** Chrome on Android may hide a site's notifications behind a spam warning. */
export const mayWarnOfSpam = () => /Android.*Chrome\//.test(navigator.userAgent);

export async function turnOffPush(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}

/** Tells the service worker which room a notification should open. */
export async function rememberRoom(): Promise<void> {
  const cache = await caches.open("gaggle");
  await cache.put("/last-room", new Response(location.pathname));
}

/** Removes notifications that the player no longer needs, having come back. */
export async function clearNotifications(): Promise<void> {
  if (pushSupport() !== "available") return;
  const registration = await navigator.serviceWorker.getRegistration();
  for (const notification of (await registration?.getNotifications()) ?? []) notification.close();
}

async function subscribe(): Promise<string> {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const response = await fetch(PUSH_KEY_PATH);
  const { publicKey } = pushKeyResponseSchema.parse(await response.json());

  let subscription = await pushManager.getSubscription();
  // The server has a new key, so notifications for the old one would never arrive.
  if (subscription && keyOf(subscription) !== publicKey) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  // The server would disconnect us for sending it a push service that it does not know.
  return pushEndpointSchema.parse(subscription.endpoint);
}

function keyOf({ options }: PushSubscription): string {
  const bytes = new Uint8Array(options.applicationServerKey ?? new ArrayBuffer(0));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
