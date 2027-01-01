/** main.tsx imports this first, so that errors while other modules load are reported too. */
import { CLIENT_ERRORS_PATH } from "@gaggle/protocol";
import { reportErrors } from "./errorReports.ts";

// In development the console is right there.
if (import.meta.env.PROD) {
  reportErrors({
    target: window,
    location: window.location,
    release: document.querySelector<HTMLMetaElement>('meta[name="release"]')?.content,
    send: (report) =>
      fetch(CLIENT_ERRORS_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
        keepalive: true,
        // Otherwise the browser names the page, and so the room, in a header.
        referrerPolicy: "no-referrer",
      }),
  });
}
