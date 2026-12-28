import { expect, test } from "@playwright/test";
import { phone, startRoom } from "./helpers.ts";

test("turn notifications can be turned on and off, and stay on after reloading", async ({
  browser,
}) => {
  const ann = await phone(browser);
  // Test browsers cannot reach a real push service, so this stands in for one.
  await ann.addInitScript(() => {
    const KEY = "test:subscribed";
    const subscription = (key: string) => ({
      endpoint: "https://fcm.googleapis.com/fcm/send/test",
      options: {
        applicationServerKey: Uint8Array.from(
          atob(key.replaceAll("-", "+").replaceAll("_", "/")),
          (c) => c.charCodeAt(0),
        ).buffer,
      },
      unsubscribe: async () => localStorage.removeItem(KEY),
    });
    const pushManager = {
      getSubscription: async () => {
        const key = localStorage.getItem(KEY);
        return key && subscription(key);
      },
      subscribe: async ({ applicationServerKey: key }: { applicationServerKey: string }) => {
        localStorage.setItem(KEY, key);
        return subscription(key);
      },
    };
    const registration = { pushManager, getNotifications: async () => [] };
    const serviceWorker = {
      register: async () => registration,
      getRegistration: async () => registration,
      ready: Promise.resolve(registration),
    };
    Object.defineProperty(navigator, "serviceWorker", { value: serviceWorker });
    Object.defineProperty(window, "PushManager", { value: class {}, configurable: true });
    Object.defineProperty(window, "Notification", {
      value: { permission: "granted", requestPermission: async () => "granted" },
    });
  });
  await startRoom(ann, "Ann");
  const settings = ann.getByRole("button", { name: "Settings" });
  await settings.click();

  await ann.getByRole("button", { name: "Notify me when it's my turn" }).click();
  await expect(ann.getByRole("button", { name: "Turn off notifications" })).toBeEnabled();
  await ann.reload();
  await settings.click();
  await ann.getByRole("button", { name: "Turn off notifications" }).click();
  await expect(ann.getByRole("button", { name: "Notify me when it's my turn" })).toBeEnabled();
  await ann.reload();
  await settings.click();
  await expect(ann.getByRole("button", { name: "Notify me when it's my turn" })).toBeEnabled();
  // The server disconnects anyone whose messages it does not understand.
  await expect(ann.getByText("Reconnecting…")).toBeHidden();
});
