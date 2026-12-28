import { Button, TextField } from "@gaggle/game-kit/ui";
import { MAX_NAME_LENGTH, playerNameSchema } from "@gaggle/protocol";
import { useEffect, useState } from "react";
import { FullScreenDialog } from "./FullScreenDialog.tsx";
import { SettingsIcon } from "./icons.tsx";
import { saveName } from "./identity.ts";
import type { SeatedProps } from "./RoomScreen.tsx";
import { TurnNotifications } from "./TurnNotifications.tsx";
import type { TurnNotificationControls } from "./useTurnNotifications.ts";

interface Props extends SeatedProps {
  notifications: TurnNotificationControls;
}

export function SettingsButton({ notifications, ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Settings"
        onClick={() => setOpen(true)}
        className="flex size-11 items-center justify-center rounded-lg"
      >
        <SettingsIcon />
      </button>
      {open && (
        <FullScreenDialog label="Settings" onClose={() => setOpen(false)}>
          <h1 className="font-extrabold text-3xl">Settings</h1>
          <NameSetting {...props} />
          <TurnNotifications {...notifications} />
        </FullScreenDialog>
      )}
    </>
  );
}

function NameSetting({ view, you, online, notice, send }: SeatedProps) {
  const current = view.players.find((p) => p.id === you)?.name ?? "";
  const [name, setName] = useState(current);
  const [requested, setRequested] = useState<string | null>(null);
  const parsed = playerNameSchema.safeParse(name);
  const changed = parsed.success && parsed.data !== current;
  const accepted = requested === current;

  // Only a name that the room accepted is worth offering in the next one.
  useEffect(() => {
    if (accepted) saveName(current);
  }, [accepted, current]);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!online || !changed) return;
        setRequested(parsed.data);
        send({ type: "rename", name: parsed.data });
      }}
    >
      <TextField
        label="Your name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={MAX_NAME_LENGTH}
        enterKeyHint="done"
      />
      <Button type="submit" variant="secondary" disabled={!online || !changed}>
        Save name
      </Button>
      {accepted && !changed && (
        <p role="status" className="text-center">
          Saved
        </p>
      )}
      {requested !== null && !accepted && notice === "name-taken" && (
        <p role="alert" className="font-medium text-coral-deep">
          Someone here already has that name. Try another.
        </p>
      )}
    </form>
  );
}
