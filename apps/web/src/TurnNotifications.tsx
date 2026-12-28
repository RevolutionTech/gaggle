import { Button } from "@gaggle/game-kit/ui";
import type { TurnNotificationControls } from "./useTurnNotifications.ts";

export function TurnNotifications({ status, failed, canChange, change }: TurnNotificationControls) {
  if (status === "none") return null;
  return (
    <section className="flex flex-col gap-2 text-center">
      <h2 className="font-bold text-xl">Turn notifications</h2>
      {status === "blocked" && (
        <p>Your browser is blocking them. Allow notifications for Gaggle in its settings.</p>
      )}
      {status === "needs-install" && (
        <p>
          To get them here, add Gaggle to your Home Screen from the Share menu. Then open it from
          there and join with the room code.
        </p>
      )}
      {status === "on" && <p>On. We'll tell you when it's your turn and you're not looking.</p>}
      {(status === "on" || status === "off") && (
        <Button variant="secondary" disabled={!canChange} onClick={() => change(status === "off")}>
          {status === "on" ? "Turn off notifications" : "Notify me when it's my turn"}
        </Button>
      )}
      {failed && (
        <p role="alert" className="font-medium text-coral-deep">
          That didn't work. Check your connection and try again.
        </p>
      )}
    </section>
  );
}
