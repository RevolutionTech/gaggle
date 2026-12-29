import { mayWarnOfSpam } from "./push.ts";
import type { TurnNotificationControls } from "./useTurnNotifications.ts";

const EXPLANATIONS: Record<TurnNotificationControls["status"], string> = {
  on: "We'll tell you when it's your turn and you're not looking.",
  off: "We can tell you when it's your turn and you're not looking.",
  blocked: "Your browser is blocking them. Allow notifications for Gaggle in its settings.",
  "needs-install":
    "To get them here, add Gaggle to your Home Screen from the Share menu. Then open it from there and join with the room code.",
  none: "This browser doesn't support them.",
};

export function TurnNotifications({
  status,
  failed,
  sampleShown,
  canChange,
  change,
}: TurnNotificationControls) {
  const available = status === "on" || status === "off";
  return (
    <section className="flex flex-col gap-1">
      <label className="flex min-h-11 items-center justify-between gap-4 font-medium">
        Turn notifications
        <input
          type="checkbox"
          role="switch"
          aria-describedby="turn-notifications-explanation"
          checked={status === "on"}
          aria-checked={status === "on"}
          disabled={!available || !canChange}
          onChange={(event) => change(event.target.checked)}
          className="relative h-8 w-14 shrink-0 appearance-none rounded-full border-2 border-navy bg-white before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-navy before:transition-transform checked:bg-yellow checked:before:translate-x-6 disabled:opacity-40"
        />
      </label>
      <p id="turn-notifications-explanation">{EXPLANATIONS[status]}</p>
      {status === "on" && sampleShown && (
        <div role="status" className="mt-2 rounded-xl bg-yellow/40 px-4 py-3">
          <p className="font-medium">We just sent you a sample notification.</p>
          {mayWarnOfSpam() && (
            <p>
              If Chrome calls it possible spam, tap <strong>Show notification</strong> and then{" "}
              <strong>Always allow</strong>, or you could miss your turn.
            </p>
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="font-medium text-coral-deep">
          That didn't work. Check your connection and try again.
        </p>
      )}
    </section>
  );
}
