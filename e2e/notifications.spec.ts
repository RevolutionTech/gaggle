import { expect } from "@playwright/test";
import { phone, startRoom, test } from "./helpers.ts";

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
    const active = {
      postMessage: (message: string) => localStorage.setItem("test:posted", message),
    };
    const registration = { pushManager, getNotifications: async () => [], active };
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
  const settings = ann.getByRole("button", { name: "Settings" });
  const toggle = ann.getByRole("switch", { name: "Turn notifications" });
  await startRoom(ann, "Ann");
  const room = ann.url();
  await settings.click();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(toggle).toBeEnabled();

  // Brings up any warning from the browser now, rather than during a game.
  await expect(ann.getByText("We just sent you a sample notification.")).toBeVisible();
  expect(await ann.evaluate(() => localStorage.getItem("test:posted"))).toBe("show-sample");

  // The home page changes the same setting.
  await ann.goto("/");
  await settings.click();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeEnabled();
  await ann.goto(room);
  await settings.click();
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
  // The server disconnects anyone whose messages it does not understand.
  await expect(ann.getByText("Reconnecting…")).toBeHidden();
});

test("the toggle is off and disabled while notifications are blocked", async ({ browser }) => {
  const ann = await phone(browser);
  await ann.addInitScript(() => {
    // The WebKit that tests run in has no push support, like an iPhone's browser.
    Object.defineProperty(navigator, "serviceWorker", { value: {} });
    Object.defineProperty(window, "PushManager", { value: class {}, configurable: true });
    Object.defineProperty(window, "Notification", { value: { permission: "denied" } });
  });
  await ann.goto("/");
  await ann.getByRole("button", { name: "Settings" }).click();
  const toggle = ann.getByRole("switch", { name: "Turn notifications" });
  await expect(toggle).toBeDisabled();
  await expect(toggle).not.toBeChecked();
  await expect(ann.getByText("Your browser is blocking them.")).toBeVisible();
});
